import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { sendSMS } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";
import { requireCronOrAdminCaller } from "@/server/guards";
import { resolveSubscriptionReminder } from "@/lib/subscriptionReminders";
import { dispatchAccountNotification } from "@/lib/pushNotifications";
import { escapeHtml, safeApiError } from "@/lib/sanitize";

/**
 * GET / POST /api/cron/check-leases
 * 1. Rappels automatiques de loyers à J-3, J0 (jour J) et J+5 (retard) avec anti-spam par échéance,
 *    au nom du propriétaire/agence (Email + SMS + Push).
 * 2. Alerte Push temps réel au bailleur lorsqu'un loyer bascule en retard (J+5).
 * 3. Contrôle automatique des abonnements fournisseurs expirés.
 */
export async function GET(request: NextRequest) {
  try {
    const guard = await requireCronOrAdminCaller(request);
    if (!guard.ok) return guard.errorResponse!;

    const now = new Date();
    const todayMidnight = new Date(now);
    todayMidnight.setHours(0, 0, 0, 0);

    // 1. Récupérer les locataires actifs / en retard
    const tenantsSnapshot = await adminDb.collection("tenants").limit(500).get();

    const notifications: string[] = [];
    const sendPromises: Promise<any>[] = [];
    const agencyNameCache = new Map<string, { name: string; phone: string; email: string }>();

    const getAgencyMeta = async (supplierId: string) => {
      if (!supplierId) return { name: "Votre Propriétaire", phone: "", email: "" };
      if (agencyNameCache.has(supplierId)) return agencyNameCache.get(supplierId)!;
      try {
        const uSnap = await adminDb.collection("users").doc(supplierId).get();
        const u = uSnap.exists ? uSnap.data() || {} : {};
        const meta = {
          name: String(u.companyName || u.company || u.displayName || "Votre Propriétaire").trim(),
          phone: String(u.phone || "").trim(),
          email: String(u.email || "").trim(),
        };
        agencyNameCache.set(supplierId, meta);
        return meta;
      } catch {
        return { name: "Votre Propriétaire", phone: "", email: "" };
      }
    };

    for (const docSnap of tenantsSnapshot.docs) {
      const data = docSnap.data() || {};
      if (data.status === "PARTI" || !data.nextPayment) continue;

      const nextPaymentStr = String(data.nextPayment).split("T")[0];
      const dueDate = new Date(nextPaymentStr);
      if (Number.isNaN(dueDate.getTime())) continue;
      dueDate.setHours(0, 0, 0, 0);

      const diffDays = Math.round((dueDate.getTime() - todayMidnight.getTime()) / (24 * 60 * 60 * 1000));

      // Basculer automatiquement en statut "En retard" dès que la date est dépassée
      if (diffDays < 0 && data.status !== "En retard" && data.status !== "LATE") {
        sendPromises.push(
          docSnap.ref.set({ status: "En retard", updatedAt: FieldValue.serverTimestamp() }, { merge: true })
        );
      }

      // Palier de rappel anti-spam : J-3, J0, J+5
      let stage: "J-3" | "J0" | "J+5" | null = null;
      if (diffDays === 3) stage = "J-3";
      else if (diffDays === 0) stage = "J0";
      else if (diffDays <= -5) stage = "J+5";

      if (!stage) continue;

      const reminderKey = `${nextPaymentStr}:${stage}`;
      const sentKeys: string[] = Array.isArray(data.sentReminderKeys) ? data.sentReminderKeys : [];
      if (sentKeys.includes(reminderKey)) {
        continue; // Déjà rappelé pour cette échéance et ce palier -> zéro spam !
      }

      const tenantName = String(data.name || data.tenantName || "Locataire").trim();
      const tenantPhone = String(data.phone || data.tenantPhone || "").trim();
      const tenantEmail = String(data.email || data.tenantEmail || "").trim();
      const rentAmount = Number(data.rentAmount || 0);
      const propertyName = String(data.propertyName || "votre logement");
      const supplierId = String(data.supplierId || "");
      const agency = await getAgencyMeta(supplierId);
      const dueDateFr = dueDate.toLocaleDateString("fr-FR");
      const contactHint = agency.phone ? ` Contact : ${agency.phone}.` : "";

      let smsMessage = "";
      let emailSubject = "";
      let emailHeadline = "";

      if (stage === "J-3") {
        smsMessage = `${agency.name}: Bonjour ${tenantName}, rappel amical : votre loyer de $${rentAmount} (${propertyName}) arrive à échéance dans 3 jours (${dueDateFr}).${contactHint}`;
        emailSubject = `Rappel de loyer dans 3 jours ($${rentAmount}) — ${agency.name}`;
        emailHeadline = "Votre loyer arrive à échéance dans 3 jours";
      } else if (stage === "J0") {
        smsMessage = `${agency.name}: Bonjour ${tenantName}, votre loyer de $${rentAmount} (${propertyName}) arrive à échéance aujourd'hui (${dueDateFr}). Merci de procéder au règlement.${contactHint}`;
        emailSubject = `Échéance loyer aujourd'hui ($${rentAmount}) — ${agency.name}`;
        emailHeadline = "Votre loyer arrive à échéance aujourd’hui";
      } else {
        smsMessage = `${agency.name} (URGENT): Bonjour ${tenantName}, votre loyer de $${rentAmount} prévu le ${dueDateFr} est en retard. Merci de régulariser votre situation.${contactHint}`;
        emailSubject = `URGENT : Loyer en retard ($${rentAmount}) — ${agency.name}`;
        emailHeadline = "Rappel urgent : votre loyer est en retard";
      }

      if (tenantPhone) {
        sendPromises.push(sendSMS(tenantPhone, smsMessage).catch(() => {}));
        notifications.push(`SMS [${stage}] à ${tenantPhone}`);
      }

      if (tenantEmail && tenantEmail.includes("@")) {
        const html = `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;background:#0F1D27;color:#F8FAFC;border-radius:16px;overflow:hidden;border:1px solid #1E3343;">
            <div style="padding:20px 26px;background:#0B161E;border-bottom:1px solid #1E3343;">
              <div style="font-size:18px;font-weight:800;color:#FFFFFF;">${escapeHtml(agency.name)}</div>
              <div style="font-size:11px;color:#94A3B8;margin-top:2px;">Gestion Locative · ${escapeHtml(propertyName)}</div>
            </div>
            <div style="padding:26px;">
              <h2 style="margin:0 0 10px;font-size:18px;color:${stage === "J+5" ? "#FCA5A5" : "#FFFFFF"};">${escapeHtml(emailHeadline)}</h2>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#CBD5E1;">
                Bonjour <strong>${escapeHtml(tenantName)}</strong>,<br/>
                Votre loyer de <strong>$${rentAmount} USD</strong> pour <strong>${escapeHtml(propertyName)}</strong> a pour date d&apos;échéance le <strong>${escapeHtml(dueDateFr)}</strong>.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#94A3B8;">
                Merci de bien vouloir contacter directement <strong>${escapeHtml(agency.name)}</strong> pour le règlement et la réception de votre quittance de loyer.
              </p>
              ${
                agency.phone || agency.email
                  ? `<div style="margin-top:18px;padding:12px 16px;background:#0B161E;border:1px solid #1E3343;border-radius:10px;font-size:12px;color:#CBD5E1;">
                      ${agency.phone ? `<div>Tél : <strong>${escapeHtml(agency.phone)}</strong></div>` : ""}
                      ${agency.email ? `<div>Email : <strong>${escapeHtml(agency.email)}</strong></div>` : ""}
                    </div>`
                  : ""
              }
            </div>
          </div>
        `;
        sendPromises.push(sendEmail({ to: tenantEmail, subject: emailSubject, html }).catch(() => {}));
        notifications.push(`Email [${stage}] à ${tenantEmail}`);
      }

      // Alerte bailleur en cas de retard J+5
      if (stage === "J+5" && supplierId) {
        sendPromises.push(
          dispatchAccountNotification({
            userId: supplierId,
            supplierId,
            type: "system",
            title: `⚠️ Loyer impayé : ${tenantName}`,
            message: `${tenantName} (${propertyName}) a un loyer de $${rentAmount} en retard depuis le ${dueDateFr}. Une relance automatique a été envoyée.`,
            link: "/supplier/tenants",
            tag: `landlord-late-${docSnap.id}-${nextPaymentStr}`,
          }).catch(() => {})
        );
      }

      // Mémoriser le rappel envoyé pour anti-spam
      const nextSentKeys = [...sentKeys.slice(-11), reminderKey];
      sendPromises.push(
        docSnap.ref.set(
          {
            sentReminderKeys: nextSentKeys,
            lastAutoReminderStage: stage,
            lastAutoReminderAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        )
      );
    }

    // 2. Contrôle & Rappels personnalisés d'abonnement fournisseurs (J-7, J-3, J-1, J0, J+1, puis Mois 1 → Mois 12 sur 1 an)
    try {
      const suppliersSnapshot = await adminDb
        .collection("users")
        .where("role", "in", [
          "SUPPLIER",
          "supplier",
          "SUPPLIER_IMMO",
          "supplier_immo",
          "SUPPLIER_SAVEURS",
          "SUPPLIER_MODE",
          "SUPPLIER_CONNECT",
          "FOURNISSEUR",
        ])
        .get();

      let monthlyFeeUsd = 50;
      try {
        const settingsSnap = await adminDb.collection("settings").doc("platform").get();
        const fee = Number(settingsSnap.data()?.monthlySubscriptionPrice);
        if (fee > 0) monthlyFeeUsd = fee;
      } catch {}

      suppliersSnapshot.forEach((docSnap: any) => {
        const sData = docSnap.data();
        if (!sData.subscriptionEndDate) return;
        // Ignorer les boutiques officielles Admin (exemptées) et les comptes supprimés
        if (sData.isOfficialAdminStore || sData.isAdminSupplier || sData.isDeleted) return;

        const endDate = sData.subscriptionEndDate?.toDate
          ? sData.subscriptionEndDate.toDate()
          : new Date(sData.subscriptionEndDate);

        const supName = sData.displayName || sData.name || sData.company || "Partenaire";
        const shopName = sData.companyName || sData.company || supName;

        // Suspension automatique si expiré et pas encore bloqué
        if (now > endDate && sData.subscriptionStatus !== "SUSPENDED_PAYMENT" && !sData.isBlocked) {
          sendPromises.push(
            adminDb.collection("users").doc(docSnap.id).update({
              subscriptionStatus: "SUSPENDED_PAYMENT",
              isBlocked: true,
              blockedAt: now.toISOString(),
            })
          );
        }

        const decision = resolveSubscriptionReminder({
          now,
          endDate,
          supplierName: supName,
          shopName,
          monthlyFeeUsd,
          sentKeys: sData.subscriptionRemindersSent || {},
        });

        if (!decision) return;

        // Marquer le palier comme envoyé (verrou anti-doublon par cycle d'échéance)
        sendPromises.push(
          adminDb
            .collection("users")
            .doc(docSnap.id)
            .set(
              {
                subscriptionRemindersSent: {
                  [decision.cycleKey]: now.toISOString(),
                },
                lastSubscriptionReminderAt: now.toISOString(),
                lastSubscriptionReminderStage: decision.stage,
              },
              { merge: true }
            )
            .catch(() => {})
        );

        // Notification in-app dans l'espace fournisseur
        sendPromises.push(
          adminDb
            .collection("inapp_notifications")
            .add({
              supplierId: docSnap.id,
              userId: docSnap.id,
              type: "subscription_reminder",
              stage: decision.stage,
              title: decision.inAppTitle,
              message: decision.inAppMessage,
              link: "/supplier/finance",
              read: false,
              time: Date.now(),
              createdAt: FieldValue.serverTimestamp(),
            })
            .catch(() => {})
        );

        const supPhone = sData.phone;
        if (supPhone) {
          sendPromises.push(sendSMS(supPhone, decision.smsText).catch(() => {}));
          notifications.push(`SMS Rappel [${decision.stage}] à ${supPhone}`);
        }
        if (sData.email) {
          sendPromises.push(
            sendEmail({
              to: sData.email,
              subject: decision.subject,
              html: decision.emailHtml,
            }).catch(() => {})
          );
          notifications.push(`Email Rappel [${decision.stage}] à ${sData.email}`);
        }
      });
    } catch (supErr) {
      console.error("Erreur vérification fournisseurs dans Cron:", supErr);
    }

    await Promise.allSettled(sendPromises);

    return NextResponse.json({
      success: true,
      message: `Cron exécuté avec succès. ${notifications.length} notifications et vérifications traitées.`,
      logs: notifications,
    });
  } catch (error: any) {
    console.error("Erreur Cron check-leases:", error);
    return NextResponse.json({ error: safeApiError(error, "Erreur interne du serveur.") }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
