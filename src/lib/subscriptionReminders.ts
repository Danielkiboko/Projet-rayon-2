import { escapeHtml } from "@/lib/sanitize";

export type ReminderStage =
  | "PRE_7D"
  | "PRE_3D"
  | "PRE_1D"
  | "EXPIRED_D0"
  | "POST_1D"
  | "POST_M1"
  | "POST_M2"
  | "POST_M3"
  | "POST_M4"
  | "POST_M5"
  | "POST_M6"
  | "POST_M7"
  | "POST_M8"
  | "POST_M9"
  | "POST_M10"
  | "POST_M11"
  | "POST_M12";

export interface ReminderDecision {
  stage: ReminderStage;
  cycleKey: string;
  shouldSuspend: boolean;
  subject: string;
  smsText: string;
  inAppTitle: string;
  inAppMessage: string;
  emailHtml: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Calcule le palier de rappel d'abonnement applicable à un fournisseur à l'instant `now`.
 * Couvre : J-7, J-3, J-1, J0 (expiration/blocage), J+1, puis 1 rappel personnalisé chaque mois
 * pendant toute une année (Mois 1 à Mois 12 = J+30 à J+360).
 */
export function resolveSubscriptionReminder(params: {
  now: Date;
  endDate: Date;
  supplierName: string;
  shopName: string;
  monthlyFeeUsd?: number;
  sentKeys?: Record<string, unknown>;
  renewUrl?: string;
}): ReminderDecision | null {
  const {
    now,
    endDate,
    supplierName,
    shopName,
    monthlyFeeUsd = 50,
    sentKeys = {},
    renewUrl = "https://rayons.net/supplier/finance",
  } = params;

  if (Number.isNaN(endDate.getTime())) return null;

  const endDayStart = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
  const nowDayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((endDayStart - nowDayStart) / MS_PER_DAY);
  // diffDays > 0 => avant expiration (J-7, J-3, J-1)
  // diffDays === 0 or now > endDate => expiré (J0)
  // diffDays < 0 => jours écoulés après expiration (J+1, J+30... J+360)

  const daysPast = -diffDays;
  let stage: ReminderStage | null = null;

  if (diffDays === 7) stage = "PRE_7D";
  else if (diffDays === 3) stage = "PRE_3D";
  else if (diffDays === 1) stage = "PRE_1D";
  else if (diffDays === 0 && now >= endDate) stage = "EXPIRED_D0";
  else if (daysPast === 1) stage = "POST_1D";
  else if (daysPast >= 30 && daysPast <= 365) {
    // 1 rappel par mois sur toute l'année (Mois 1 = J+30, Mois 2 = J+60 ... Mois 12 = J+360)
    const monthIndex = Math.floor(daysPast / 30);
    if (monthIndex >= 1 && monthIndex <= 12) {
      // Fenêtre de tolérance de 3 jours autour de chaque palier mensuel pour résister à un éventuel raté de cron
      const targetDay = monthIndex * 30;
      if (daysPast >= targetDay && daysPast <= targetDay + 3) {
        stage = `POST_M${monthIndex}` as ReminderStage;
      }
    }
  } else if (now > endDate && daysPast === 0) {
    stage = "EXPIRED_D0";
  }

  if (!stage) return null;

  const expiryKey = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;
  const cycleKey = `${expiryKey}_${stage}`;

  if (sentKeys && sentKeys[cycleKey]) {
    return null;
  }

  const formattedDate = endDate.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const safeName = supplierName.trim() || "Partenaire";
  const safeShop = shopName.trim() || safeName;
  const feeStr = `$${monthlyFeeUsd}`;

  const copy = buildPersonalizedCopy({
    stage,
    name: safeName,
    shop: safeShop,
    formattedDate,
    feeStr,
    renewUrl,
  });

  const emailHtml = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:600px;margin:0 auto;background:#0F1D27;color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid rgba(199,211,0,0.25);">
      <div style="padding:26px 28px;border-bottom:2px solid #C7D300;background:#142430;">
        <h1 style="margin:0;font-size:22px;font-weight:800;color:#ffffff;">Rayons<span style="color:#C7D300;">.net</span></h1>
        <p style="margin:6px 0 0;font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(copy.badge)}</p>
      </div>
      <div style="padding:28px;">
        <p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#ffffff;">Bonjour ${escapeHtml(safeName)},</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#cbd5e1;">${escapeHtml(copy.body)}</p>
        <div style="background:#142430;border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:14px 16px;margin-bottom:22px;font-size:13px;color:#e2e8f0;">
          <div><strong>Boutique :</strong> ${escapeHtml(safeShop)}</div>
          <div style="margin-top:4px;"><strong>Date d'échéance :</strong> ${escapeHtml(formattedDate)}</div>
          <div style="margin-top:4px;"><strong>Abonnement mensuel :</strong> <span style="color:#C7D300;font-weight:700;">${escapeHtml(feeStr)} / mois</span></div>
        </div>
        <div style="text-align:center;">
          <a href="${escapeHtml(renewUrl)}" style="display:inline-block;background:#C7D300;color:#0F1D27;font-weight:800;font-size:14px;padding:13px 28px;border-radius:10px;text-decoration:none;">
            ${escapeHtml(copy.ctaLabel)}
          </a>
        </div>
      </div>
      <div style="padding:16px 28px;border-top:1px solid rgba(255,255,255,0.08);text-align:center;font-size:11px;color:#64748b;">
        Rayons.net · Espace Partenaires &amp; Fournisseurs · Kinshasa, RDC
      </div>
    </div>
  `;

  return {
    stage,
    cycleKey,
    shouldSuspend: stage === "EXPIRED_D0",
    subject: copy.subject,
    smsText: copy.sms,
    inAppTitle: copy.inAppTitle,
    inAppMessage: copy.body,
    emailHtml,
  };
}

function buildPersonalizedCopy(ctx: {
  stage: ReminderStage;
  name: string;
  shop: string;
  formattedDate: string;
  feeStr: string;
  renewUrl: string;
}) {
  const { stage, name, shop, formattedDate, feeStr, renewUrl } = ctx;

  switch (stage) {
    case "PRE_7D":
      return {
        badge: "Rappel préventif — J-7",
        subject: `📅 Rappel : votre abonnement ${shop} expire dans 7 jours — Rayons.net`,
        inAppTitle: "Abonnement : échéance dans 7 jours",
        body: `Votre abonnement Rayons.net pour la boutique "${shop}" arrive à échéance le ${formattedDate} (dans 7 jours). Pensez à renouveler (${feeStr}) dès cette semaine pour garder vos produits en ligne sans interruption.`,
        sms: `Rayons.net: Bonjour ${name}, votre abonnement pour ${shop} expire dans 7 jours (${formattedDate}). Renouvelez (${feeStr}) sur ${renewUrl}`,
        ctaLabel: "Renouveler mon abonnement",
      };
    case "PRE_3D":
      return {
        badge: "Rappel prioritaire — J-3",
        subject: `⏳ Plus que 3 jours avant l'échéance de ${shop} — Rayons.net`,
        inAppTitle: "Abonnement : plus que 3 jours",
        body: `Il ne reste que 3 jours avant l'échéance de votre abonnement "${shop}" prévue le ${formattedDate}. Régularisez votre renouvellement (${feeStr}) pour éviter toute mise en pause de votre boutique.`,
        sms: `Rayons.net: ${name}, plus que 3 jours avant l'echeance (${formattedDate}) de ${shop}. Renouvelez (${feeStr}) sur ${renewUrl}`,
        ctaLabel: "Régulariser maintenant",
      };
    case "PRE_1D":
      return {
        badge: "Dernier rappel — J-1",
        subject: `⚠️ Demain : échéance de votre abonnement ${shop} — Rayons.net`,
        inAppTitle: "Dernier jour avant expiration !",
        body: `Votre abonnement pour "${shop}" expire demain (${formattedDate}). Renouvelez dès aujourd'hui (${feeStr}) par Mobile Money ou Carte Visa afin que vos clients continuent à commander sans coupure.`,
        sms: `URGENT Rayons.net: ${name}, votre abonnement ${shop} expire demain (${formattedDate}). Renouvelez (${feeStr}) sur ${renewUrl}`,
        ctaLabel: "Renouveler avant demain",
      };
    case "EXPIRED_D0":
      return {
        badge: "Échéance atteinte — Compte en pause",
        subject: `🔒 Votre boutique ${shop} est mise en pause — Rayons.net`,
        inAppTitle: "Abonnement expiré — Boutique en pause",
        body: `Votre abonnement pour "${shop}" est arrivé à échéance le ${formattedDate}. Votre boutique est temporairement mise en pause (publications et messagerie verrouillées). Vos produits restent sauvegardés : régularisez (${feeStr}) pour réactiver immédiatement.`,
        sms: `URGENT Rayons.net: Bonjour ${name}, votre abonnement ${shop} est expire. Votre compte est en pause. Reglez ${feeStr} sur ${renewUrl} pour reactiver.`,
        ctaLabel: "Réactiver ma boutique",
      };
    case "POST_1D":
      return {
        badge: "Relance J+1 — Boutique en pause depuis hier",
        subject: `👋 ${name}, réactivez votre boutique ${shop} en 1 clic — Rayons.net`,
        inAppTitle: "Votre boutique est en pause depuis hier",
        body: `Votre vitrine "${shop}" est en pause depuis hier (${formattedDate}). Vos articles et votre historique sont intacts ! Il vous suffit de renouveler votre abonnement (${feeStr}) pour reprendre vos ventes dès aujourd'hui.`,
        sms: `Rayons.net: Bonjour ${name}, ${shop} est en pause depuis hier. Vos articles sont conserves : reactivez en 1 clic (${feeStr}) sur ${renewUrl}`,
        ctaLabel: "Reprendre mes ventes",
      };
    default: {
      const monthNum = Number(stage.replace("POST_M", "")) || 1;
      const monthlyAngles: Record<number, string> = {
        1: `Cela fait 1 mois que votre boutique "${shop}" est en pause sur Rayons.net. Des acheteurs recherchent chaque jour des produits dans votre rayon : réactivez votre accès (${feeStr}) pour retrouver vos ventes.`,
        2: `2 mois sans activité sur "${shop}" : vos fiches produits sont toujours prêtes et sauvegardées. Revenez sur Rayons.net en un clic (${feeStr}) pour capter les nouvelles commandes du mois.`,
        3: `3 mois déjà ! De nouveaux clients commandent chaque semaine sur Rayons.net à Kinshasa et en provinces. Votre boutique "${shop}" n'attend que votre réactivation (${feeStr}).`,
        4: `Bonjour ${name}, cela fait 4 mois que "${shop}" est en veille. Votre catalogue est intact : reprenez vos ventes dès aujourd'hui avec un simple renouvellement (${feeStr}).`,
        5: `5 mois depuis votre dernier abonnement pour "${shop}". Rayons.net continue de grandir avec de nouveaux paiements sécurisés (Mobile Money & Visa). Rejoignez à nouveau les vendeurs actifs !`,
        6: `Cela fait 6 mois que "${shop}" est en pause. Bonne nouvelle : toutes vos données et produits sont toujours conservés en sécurité. Réactivez votre boutique (${feeStr}) quand vous êtes prêt.`,
        7: `7 mois sans vente sur Rayons.net pour "${shop}". Vos clients peuvent retrouver vos produits immédiatement par leur N° Produit dès que votre abonnement (${feeStr}) est réactivé.`,
        8: `8 mois depuis la mise en pause de "${shop}". Envie de relancer votre activité en ligne ? Votre espace vendeur est prêt à redémarrer en moins de 2 minutes (${feeStr}).`,
        9: `9 mois déjà que "${shop}" n'est plus visible publiquement. Profitez des nouveaux outils vendeurs de Rayons.net en réactivant votre abonnement mensuel (${feeStr}).`,
        10: `10 mois depuis votre dernier renouvellement pour "${shop}". Ne laissez pas votre vitrine dormir : réactivez votre compte (${feeStr}) et publiez vos nouveautés.`,
        11: `11 mois de pause pour "${shop}" sur Rayons.net. Votre espace marchand reste disponible — un simple renouvellement (${feeStr}) suffit pour remettre toute votre boutique en ligne.`,
        12: `Cela fait 1 an que votre abonnement "${shop}" a expiré (${formattedDate}). C'est notre rappel annuel : si vous souhaitez relancer votre boutique sur Rayons.net (${feeStr}), vos accès vous attendent toujours.`,
      };
      const body = monthlyAngles[monthNum] || monthlyAngles[1];
      return {
        badge: `Relance mensuelle — Mois ${monthNum}/12`,
        subject:
          monthNum === 12
            ? `🗓️ 1 an déjà : votre boutique ${shop} vous attend sur Rayons.net`
            : `✨ Mois ${monthNum} : relancez votre boutique ${shop} sur Rayons.net`,
        inAppTitle: `Relance abonnement (Mois ${monthNum})`,
        body,
        sms: `Rayons.net (Mois ${monthNum}): Bonjour ${name}, votre boutique ${shop} est toujours sauvegardee. Reactivez vos ventes (${feeStr}) sur ${renewUrl}`,
        ctaLabel: "Réactiver ma boutique maintenant",
      };
    }
  }
}
