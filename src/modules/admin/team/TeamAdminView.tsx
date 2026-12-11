"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { 
  Users, 
  ShieldAlert, 
  Search, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Check, 
  X, 
  Plus, 
  Wallet, 
  Database, 
  ShieldCheck, 
  Sparkles, 
  Trash2, 
  UserCheck, 
  Mail, 
  Phone,
  Crown,
  Truck,
  ChevronDown,
  ChevronUp,
  Layers,
  Eye,
  Building2,
} from "lucide-react";
import { db, auth } from "@/lib/firebase";
import { collection, query, where, getDocs, doc, updateDoc, onSnapshot, serverTimestamp, limit } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";
import { isSuperAdmin, hasAdminAccess, SUPER_ADMIN_EMAILS } from "@/lib/permissions";
import { 
  StaffPosition, 
  StaffPermission, 
  ALL_STAFF_POSITIONS, 
  resolveStaffPermissions 
} from "@/domain/permissions";
import ValidationSuccessView from "@/modules/shared/components/ui/ValidationSuccessView";
import toast from "react-hot-toast";
import { useConfirm } from "@/context/ConfirmContext";

interface TeamMember {
  id: string;
  name: string;
  displayName?: string;
  email: string;
  role: string;
  accountType?: string;
  phoneNumber?: string;
  status?: string;
  positions?: StaffPosition[];
  permissions?: StaffPermission[];
  createdAt?: any;
}

export default function AdminTeamPage() {
  const { user, userData, loading } = useAuth();
  const router = useRouter();
  const confirmDialog = useConfirm();

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [subSuppliers, setSubSuppliers] = useState<any[]>([]);
  const [activeTeamTab, setActiveTeamTab] = useState<"internal" | "sub_agents">("internal");
  const [pendingDrivers, setPendingDrivers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);

  // Modal creation states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPositions, setNewPositions] = useState<StaffPosition[]>(["GESTIONNAIRE_ADMIN"]);
  const [isCreating, setIsCreating] = useState(false);

  // Modal edit positions states
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editPositions, setEditPositions] = useState<StaffPosition[]>([]);

  // Search & promote existing user
  const [searchEmail, setSearchEmail] = useState("");
  const [searchedUser, setSearchedUser] = useState<any>(null);
  const [selectedPromotePositions, setSelectedPromotePositions] = useState<StaffPosition[]>(["GESTIONNAIRE_ADMIN"]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const isSuper = isSuperAdmin(user, userData);
  const isAuthorized = hasAdminAccess(user, userData);

  function extractPositions(data: any): StaffPosition[] {
    if (Array.isArray(data.staffProfile?.positions) && data.staffProfile.positions.length > 0) {
      const valid = data.staffProfile.positions.filter((p: any) => p in ALL_STAFF_POSITIONS);
      if (valid.length > 0) return valid;
    }
    const r = (data.role || "").toUpperCase();
    if (r.includes("SUPER") || r === "SUB_ADMIN" || r === "ADMIN" || r === "SUBADMIN") return ["SUB_ADMIN"];
    if (r.includes("FINANCE")) return ["RESPONSABLE_FINANCIER"];
    if (r.includes("DB") || r.includes("TECH") || r.includes("CATALOGUE")) return ["RESPONSABLE_CATALOGUE"];
    if (r.includes("OPS") || r.includes("LOGISTIQUE")) return ["RESPONSABLE_LOGISTIQUE"];
    if (r.includes("SUPPORT")) return ["SUPPORT_CLIENT"];
    return ["GESTIONNAIRE_ADMIN"];
  }

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push("/login");
      } else if (!isAuthorized) {
        router.push("/");
      }
    }
  }, [user, isAuthorized, loading, router]);

  // Real-time listener for internal staff / fonctionnaires
  useEffect(() => {
    if (!user || !isAuthorized) return;

    setIsLoading(true);
    const staffRoles = [
      "SUPER_ADMIN", "superAdmin", "SUPERADMIN",
      "ADMIN_FINANCE", "admin_finance",
      "ADMIN_DB", "admin_db", "ADMIN_TECH",
      "SUB_ADMIN", "sub_admin", "ADMIN_OPS",
      "ADMIN", "admin", "STAFF", "staff",
      "GESTIONNAIRE_ADMIN", "RESPONSABLE_LOGISTIQUE",
      "RESPONSABLE_FINANCIER", "RESPONSABLE_CATALOGUE",
      "SUPPORT_CLIENT"
    ];

    const q = query(collection(db, "users"), where("role", "in", staffRoles), limit(100));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const members: TeamMember[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const emailLower = (data.email || "").toLowerCase().trim();
        const isOwnerSuperAdmin =
          SUPER_ADMIN_EMAILS.includes(emailLower) ||
          emailLower === "admin@rayons.net" ||
          data.isSuperAdmin === true ||
          (data.role || "").toUpperCase() === "SUPER_ADMIN" ||
          (data.role || "").toUpperCase() === "SUPERADMIN";

        // Auto-réparation : si le compte Super Admin a été accidentellement affecté à un poste subalterne (ex: SUPPORT_CLIENT),
        // on restaure immédiatement son statut exclusif de Directeur Général (SUPER_ADMIN) en base.
        if (SUPER_ADMIN_EMAILS.includes(emailLower) && (data.role !== "SUPER_ADMIN" || data.staffProfile)) {
          updateDoc(doc(db, "users", docSnap.id), {
            role: "SUPER_ADMIN",
            accountType: "STAFF",
            isSuperAdmin: true,
            roleTitle: "Directeur Général (Super Admin)",
            department: "Direction Générale",
            staffProfile: null,
          }).catch((e) => console.warn("Auto-heal SuperAdmin warning:", e));
        }

        // Le Super Administrateur (Directeur Général) n'est PAS un fonctionnaire subalterne (Support, Finance, etc.) :
        // il ne doit jamais apparaître comme un agent de support ou être modifiable dans la liste des fonctionnaires.
        if (isOwnerSuperAdmin) {
          return;
        }

        const extracted = extractPositions(data);
        members.push({
          id: docSnap.id,
          name: data.displayName || `${data.firstName || ''} ${data.lastName || ''}`.trim() || "Collaborateur",
          email: data.email || "",
          role: data.role || (extracted.includes("SUB_ADMIN") ? "SUB_ADMIN" : extracted[0]),
          accountType: data.accountType || "STAFF",
          phoneNumber: data.phoneNumber,
          status: data.status || "active",
          positions: extracted,
          permissions: data.staffProfile?.permissions || resolveStaffPermissions(extracted),
          createdAt: data.createdAt,
        });
      });
      // Sort: Super Admins first, then finance, then db, then others
      members.sort((a, b) => {
        const priority = (role: string) => {
          const r = role.toUpperCase();
          if (r.includes("SUPER")) return 1;
          if (r.includes("SUB_ADMIN") || r === "ADMIN") return 2;
          if (r.includes("FINANCE")) return 3;
          if (r.includes("DB") || r.includes("CATALOGUE")) return 4;
          return 5;
        };
        return priority(a.role) - priority(b.role);
      });

      setTeamMembers(members);
      setIsLoading(false);
    }, (err) => {
      console.warn("Team listener warning:", err.message);
      setIsLoading(false);
    });

    // Also fetch pending driver deletion requests
    const qDrivers = query(collection(db, "drivers"), where("status", "==", "pending_deletion"), limit(50));
    const unsubDrivers = onSnapshot(qDrivers, (snapshot) => {
      const drivers: any[] = [];
      snapshot.forEach((docSnap) => {
        drivers.push({ id: docSnap.id, ...docSnap.data() });
      });
      setPendingDrivers(drivers);
    }, (err) => {
      console.warn("Pending drivers listener warning:", err.message);
    });

    // Also fetch sub-agents / agency collaborators across all suppliers
    const qSub = query(collection(db, "users"), where("role", "in", ["SUB_SUPPLIER", "sub_supplier"]), limit(100));
    const unsubSub = onSnapshot(qSub, (snapshot) => {
      const subs: any[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        subs.push({
          id: docSnap.id,
          name: data.displayName || `${data.firstName || ''} ${data.lastName || ''}`.trim() || "Sous-Agent",
          email: data.email || "",
          phone: data.phone || data.phoneNumber || "",
          role: data.role || "SUB_SUPPLIER",
          parentSupplierId: data.parentSupplierId || data.createdBy || "",
          permissions: Array.isArray(data.permissions) ? data.permissions : [],
          serviceAttached: data.serviceAttached || "immo",
          status: data.status || "active",
          createdAt: data.createdAt,
        });
      });
      setSubSuppliers(subs);
    }, (err) => {
      console.warn("Pending sub-agents listener warning:", err.message);
    });

    return () => {
      unsubscribe();
      unsubDrivers();
      unsubSub();
    };
  }, [user, isAuthorized]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchEmail.trim()) return;
    
    setIsSearching(true);
    setSearchError("");
    setSearchedUser(null);

    const normalizedSearchEmail = searchEmail.trim().toLowerCase();
    if (SUPER_ADMIN_EMAILS.includes(normalizedSearchEmail) || normalizedSearchEmail === "admin@rayons.net") {
      setSearchError("Ce compte appartient à la Direction Générale (Super Administrateur). Il ne peut pas être affecté à un poste subalterne du Team.");
      setIsSearching(false);
      return;
    }
    
    try {
      const q = query(collection(db, "users"), where("email", "==", searchEmail.trim().toLowerCase()));
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        setSearchError("Aucun compte utilisateur trouvé avec cette adresse email.");
      } else {
        const userDoc = querySnapshot.docs[0];
        setSearchedUser({ id: userDoc.id, ...userDoc.data() });
      }
    } catch (error: any) {
      console.error("Error searching user:", error);
      setSearchError("Une erreur s'est produite lors de la recherche.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreateTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    const normalizedNewEmail = newEmail.trim().toLowerCase();
    if (SUPER_ADMIN_EMAILS.includes(normalizedNewEmail) || normalizedNewEmail === "admin@rayons.net") {
      setErrorMessage("Cette adresse email appartient au Super Administrateur (Direction Générale) et ne peut pas être utilisée pour un membre du Team.");
      return;
    }
    setIsCreating(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error("Vous devez être connecté.");

      const displayName = `${newFirstName} ${newLastName}`.trim() || newEmail.split("@")[0];
      const randomPassword = Math.random().toString(36).slice(-10) + "A1@";

      const chosenPositions = newPositions.length > 0 ? newPositions : ["GESTIONNAIRE_ADMIN" as StaffPosition];
      const perms = resolveStaffPermissions(chosenPositions);
      const primaryRole = chosenPositions.includes("SUB_ADMIN") ? "SUB_ADMIN" : chosenPositions[0];
      const roleTitles = chosenPositions.map(p => ALL_STAFF_POSITIONS[p]?.label || p).join(" & ");

      const res = await fetch("/api/users/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: newEmail.trim().toLowerCase(),
          password: randomPassword,
          displayName,
          roleToCreate: primaryRole,
          extraData: {
            isInternalStaff: true,
            accountType: "STAFF",
            staffProfile: {
              positions: chosenPositions,
              permissions: perms,
              department: roleTitles,
            },
            roleTitle: roleTitles,
            department: roleTitles,
          },
          notificationMethod: "email",
          phoneNumber: newPhone ? newPhone.trim() : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erreur lors de la création du collaborateur.");
      }

      setSuccessMessage(`Le compte Team "${displayName}" a été créé avec les attributions : ${roleTitles}.`);
      setIsCreateModalOpen(false);
      setNewFirstName("");
      setNewLastName("");
      setNewEmail("");
      setNewPhone("");
      setNewPositions(["GESTIONNAIRE_ADMIN"]);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "Erreur lors de la création.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveMemberPositions = async () => {
    if (!editingMember) return;
    const targetEmail = (editingMember.email || "").toLowerCase().trim();
    if (SUPER_ADMIN_EMAILS.includes(targetEmail) || targetEmail === "admin@rayons.net") {
      toast.error("Action interdite : Le Super Administrateur (Directeur Général) ne peut pas être affecté à un poste subalterne.");
      setEditingMember(null);
      return;
    }
    if (editPositions.length === 0) {
      toast.error("Veuillez assigner au moins un poste ou fonction.");
      return;
    }

    setIsUpdating(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const perms = resolveStaffPermissions(editPositions);
      const primaryRole = editPositions.includes("SUB_ADMIN") ? "SUB_ADMIN" : editPositions[0];
      const dept = editPositions.map(p => ALL_STAFF_POSITIONS[p]?.label || p).join(" & ");

      await updateDoc(doc(db, "users", editingMember.id), {
        role: primaryRole,
        accountType: "STAFF",
        isInternalStaff: true,
        staffProfile: {
          positions: editPositions,
          permissions: perms,
          department: dept,
        },
        roleTitle: dept,
        updatedAt: serverTimestamp(),
      });

      setSuccessMessage(`Fonctions mises à jour pour ${editingMember.name} : ${dept}.`);
      setEditingMember(null);
    } catch (err: any) {
      console.error("Error updating member positions:", err);
      setErrorMessage("Erreur lors de la mise à jour des attributions.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleChangeRole = async (userId: string, targetRole: string) => {
    if (!isSuper) {
      toast.error("Seul le Super Administrateur peut modifier les attributions de l'équipe.");
      return;
    }
    const targetMember = teamMembers.find(m => m.id === userId);
    const targetEmail = (targetMember?.email || "").toLowerCase().trim();
    if (targetMember && (SUPER_ADMIN_EMAILS.includes(targetEmail) || targetMember.role?.toUpperCase().includes("SUPER"))) {
      toast.error("Action interdite : Le Super Administrateur (Directeur Général) ne peut pas être modifié.");
      return;
    }

    setIsUpdating(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      await updateDoc(doc(db, "users", userId), {
        role: targetRole,
        isInternalStaff: true,
        updatedAt: serverTimestamp(),
      });
      setSuccessMessage(`Attribution mise à jour avec succès : ${getRoleLabel(targetRole)}.`);
    } catch (err: any) {
      console.error("Error updating role:", err);
      setErrorMessage("Erreur lors de la modification du rôle.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRevokeRole = async (userId: string, userName: string) => {
    if (!isSuper) {
      toast.error("Seul le Super Administrateur peut révoquer un collaborateur.");
      return;
    }
    const targetMember = teamMembers.find(m => m.id === userId);
    const targetEmail = (targetMember?.email || "").toLowerCase().trim();
    if (targetMember && (SUPER_ADMIN_EMAILS.includes(targetEmail) || targetMember.role?.toUpperCase().includes("SUPER"))) {
      toast.error("Action interdite : Le Super Administrateur (Directeur Général) ne peut pas être révoqué.");
      return;
    }
    const ok = await confirmDialog({
      title: "Supprimer définitivement ce compte",
      message: `Supprimer DÉFINITIVEMENT le compte de "${userName}" ? Il disparaîtra immédiatement de Firebase Auth et de la base de données (zéro accès résiduel).`,
      confirmLabel: "Supprimer définitivement",
      tone: "danger",
    });
    if (!ok) {
      return;
    }

    setIsUpdating(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("Session expirée. Veuillez vous reconnecter.");

      const res = await fetch("/api/admin/team/revoke", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId, deleteAccount: true }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Erreur lors de la suppression.");
      }

      setTeamMembers((prev) => prev.filter((m) => m.id !== userId));
      setSuccessMessage(`Le compte de "${userName}" a été supprimé définitivement et toutes ses sessions invalidées.`);
      if (searchedUser && searchedUser.id === userId) {
        setSearchedUser(null);
      }
    } catch (err: any) {
      console.error("Error deleting team member:", err);
      setErrorMessage(err?.message || "Erreur lors de la suppression.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handlePromoteSearchedUser = async () => {
    if (!searchedUser) return;
    const perms = resolveStaffPermissions(selectedPromotePositions);
    const primaryRole = selectedPromotePositions.includes("SUB_ADMIN") ? "SUB_ADMIN" : selectedPromotePositions[0];
    const dept = selectedPromotePositions.map(p => ALL_STAFF_POSITIONS[p]?.label || p).join(" & ");

    setIsUpdating(true);
    try {
      await updateDoc(doc(db, "users", searchedUser.id), {
        role: primaryRole,
        accountType: "STAFF",
        isInternalStaff: true,
        staffProfile: {
          positions: selectedPromotePositions,
          permissions: perms,
          department: dept,
        },
        roleTitle: dept,
        updatedAt: serverTimestamp(),
      });
      setSuccessMessage(`Utilisateur ${searchedUser.email} promu avec succès : ${dept}.`);
      setSearchedUser(null);
      setSearchEmail("");
    } catch (err: any) {
      console.error(err);
      setErrorMessage("Erreur lors de la promotion.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleApproveDeletion = async (driverId: string) => {
    const ok = await confirmDialog({
      title: "Supprimer ce livreur",
      message: "Voulez-vous vraiment supprimer définitivement ce livreur ?",
      confirmLabel: "Supprimer",
      tone: "danger",
    });
    if (!ok) return;
    setIsUpdating(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/users/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ uid: driverId, collectionName: 'drivers' })
      });
      if (!res.ok) throw new Error("Erreur lors de la suppression backend");
      setSuccessMessage("Livreur supprimé avec succès.");
    } catch (error: any) {
      console.error("Error deleting driver:", error);
      setErrorMessage(error.message || "Erreur lors de la suppression.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRejectDeletion = async (driverId: string) => {
    const ok = await confirmDialog({
      title: "Réactiver ce livreur",
      message: "Voulez-vous annuler la demande et réactiver ce livreur ?",
      confirmLabel: "Réactiver",
    });
    if (!ok) return;
    setIsUpdating(true);
    try {
      await updateDoc(doc(db, "drivers", driverId), { status: "active" });
      await updateDoc(doc(db, "users", driverId), { status: "active" });
      setSuccessMessage("Livreur réactivé avec succès.");
    } catch (error: any) {
      console.error("Error rejecting deletion:", error);
      setErrorMessage("Erreur lors de la réactivation.");
    } finally {
      setIsUpdating(false);
    }
  };

  const ALL_POSITIONS_LIST: StaffPosition[] = [
    "SUB_ADMIN",
    "GESTIONNAIRE_ADMIN",
    "RESPONSABLE_LOGISTIQUE",
    "RESPONSABLE_FINANCIER",
    "RESPONSABLE_CATALOGUE",
    "SUPPORT_CLIENT",
  ];

  const renderPositionBadges = (member: TeamMember) => {
    const isMemberSuperAdmin = member.role?.toUpperCase().includes("SUPER");
    if (isMemberSuperAdmin) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
          <Crown size={14} className="text-amber-400" />
          <span>Directeur Général (Super Admin)</span>
        </span>
      );
    }
    const posList = member.positions && member.positions.length > 0 ? member.positions : extractPositions(member);
    const primaryPos = posList[0];
    const primaryDef = ALL_STAFF_POSITIONS[primaryPos];
    const isExpanded = expandedMemberId === member.id;

    if (posList.length <= 1) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
          <ShieldCheck size={12} className="shrink-0" />
          <span>{primaryDef?.label || primaryPos}</span>
        </span>
      );
    }

    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
          <ShieldCheck size={12} className="shrink-0" />
          <span>{primaryDef?.label || primaryPos}</span>
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpandedMemberId(isExpanded ? null : member.id);
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/25 hover:bg-indigo-500/40 text-indigo-200 border border-indigo-500/30 transition-all cursor-pointer"
        >
          <span>+{posList.length - 1} autre{posList.length > 2 ? "s" : ""}</span>
          {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
        </button>
      </div>
    );
  };

  const renderScopeDescription = (member: TeamMember) => {
    if (member.role?.toUpperCase().includes("SUPER")) {
      return "Directeur Général : Tous les modules, paramètres & privilèges système complets";
    }
    const posList = member.positions && member.positions.length > 0 ? member.positions : extractPositions(member);
    const primaryDef = ALL_STAFF_POSITIONS[posList[0]];
    const isExpanded = expandedMemberId === member.id;

    return (
      <div className="space-y-0.5">
        <p className="line-clamp-1 text-gray-400">
          {primaryDef?.description || "Attributions administratives"}
        </p>
        {posList.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpandedMemberId(isExpanded ? null : member.id);
            }}
            className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>{isExpanded ? "Replier les attributions" : `Dérouler les ${posList.length} attributions`}</span>
            {isExpanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
          </button>
        )}
      </div>
    );
  };

  const getRoleBadge = (role: string) => {
    const r = (role || "").toUpperCase();
    if (r.includes("SUPER")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
          <Crown size={14} className="text-amber-400" />
          <span>Super Administrateur</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 uppercase tracking-wider">
        <ShieldCheck size={14} className="text-indigo-400" />
        <span>Membre du Team</span>
      </span>
    );
  };

  const getRoleLabel = (role: string) => {
    const r = (role || "").toUpperCase();
    if (r.includes("SUPER")) return "Super Administrateur";
    if (r in ALL_STAFF_POSITIONS) return ALL_STAFF_POSITIONS[r as StaffPosition]?.label;
    return "Collaborateur Interne";
  };

  const getMemberPositions = (m: TeamMember): StaffPosition[] =>
    m.positions && m.positions.length > 0 ? m.positions : extractPositions(m);

  const financeCount = teamMembers.filter((m) => {
    const pos = getMemberPositions(m);
    return pos.includes("RESPONSABLE_FINANCIER") || Boolean(m.role?.toUpperCase().includes("FINANCE"));
  }).length;
  const dbCount = teamMembers.filter((m) => {
    const pos = getMemberPositions(m);
    return (
      pos.includes("RESPONSABLE_CATALOGUE") ||
      Boolean(m.role?.toUpperCase().includes("DB") || m.role?.toUpperCase().includes("TECH"))
    );
  }).length;
  const opsCount = teamMembers.filter((m) => {
    const pos = getMemberPositions(m);
    return (
      pos.includes("RESPONSABLE_LOGISTIQUE") ||
      pos.includes("SUPPORT_CLIENT") ||
      pos.includes("GESTIONNAIRE_ADMIN") ||
      Boolean(m.role?.toUpperCase().includes("OPS"))
    );
  }).length;

  return (
    <div className="space-y-5 pb-16">
      {/* Header Exécutif */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-white tracking-tight">Team Rayons</h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-white/[0.06] text-gray-300 border border-white/10">
              {teamMembers.length} interne(s)
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1 max-w-2xl">
            Gestion de l&apos;équipe interne (Finance, Logistique, Support, Catalogue) et des sous-agents délégués.
          </p>
        </div>
        {isSuper && (
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 bg-[#C7D300] hover:bg-[#b8c400] text-[#0F1D27] px-3.5 py-2 rounded-lg font-bold transition-colors text-xs whitespace-nowrap cursor-pointer self-start sm:self-auto"
          >
            <Plus size={14} />
            <span>Nouveau Collaborateur</span>
          </button>
        )}
      </div>

      {errorMessage && (
        <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <XCircle size={15} className="text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage("")} className="text-rose-400 hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>
      )}

      {successMessage ? (
        <ValidationSuccessView
          title="C'est fait !"
          message={successMessage}
          badgeLabel="Team Mis à Jour"
          onDone={() => setSuccessMessage("")}
        />
      ) : (
        <>
          {/* 4 Cartes KPI Exécutives */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-gray-400 uppercase font-semibold tracking-wider">Staff Interne</span>
            <span className="p-1.5 bg-white/[0.05] text-gray-300 rounded-lg"><Users size={14} /></span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{teamMembers.length}</p>
        </div>

        <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-gray-400 uppercase font-semibold tracking-wider">Finance &amp; Caisse</span>
            <span className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg"><Wallet size={14} /></span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{financeCount}</p>
        </div>

        <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-gray-400 uppercase font-semibold tracking-wider">Catalogue &amp; BDD</span>
            <span className="p-1.5 bg-sky-500/10 text-sky-400 rounded-lg"><Database size={14} /></span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{dbCount}</p>
        </div>

        <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-gray-400 uppercase font-semibold tracking-wider">Opérations &amp; Support</span>
            <span className="p-1.5 bg-purple-500/10 text-purple-400 rounded-lg"><ShieldCheck size={14} /></span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{opsCount}</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-black/30 border border-white/[0.06] rounded-lg w-fit">
        <button
          onClick={() => setActiveTeamTab("internal")}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            activeTeamTab === "internal" ? "bg-white/15 text-white" : "text-gray-400 hover:text-white"
          }`}
        >
          <Users size={13} />
          <span>Team Rayons ({teamMembers.length})</span>
        </button>
        <button
          onClick={() => setActiveTeamTab("sub_agents")}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            activeTeamTab === "sub_agents" ? "bg-white/15 text-white" : "text-gray-400 hover:text-white"
          }`}
        >
          <ShieldCheck size={13} />
          <span>Sous-Agents Fournisseurs ({subSuppliers.length})</span>
        </button>
      </div>

      {/* Main Staff Table */}
      <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">
              {activeTeamTab === "internal" ? "Team & Collaborateurs Internes" : "Sous-Agents & Délégués des Fournisseurs"}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {activeTeamTab === "internal"
                ? "Membres ayant accès aux modules du panneau d'administration selon leurs fonctions assignées."
                : "Collaborateurs créés par les fournisseurs pour gérer leurs opérations de boutique."}
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-white/[0.06] text-gray-300 whitespace-nowrap">
            {activeTeamTab === "internal" ? teamMembers.length : subSuppliers.length} membre{((activeTeamTab === "internal" ? teamMembers.length : subSuppliers.length) > 1) ? "s" : ""}
          </span>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-300">
            <thead className="text-[10px] uppercase bg-white/[0.01] text-gray-500 tracking-wider border-b border-white/[0.08]">
              {activeTeamTab === "internal" ? (
                <tr>
                  <th className="px-4 py-3 font-semibold">Collaborateur</th>
                  <th className="px-4 py-3 font-semibold">Postes & Fonctions Attribués</th>
                  <th className="px-4 py-3 font-semibold">Périmètre d'Accès</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              ) : (
                <tr>
                  <th className="px-4 py-3 font-semibold">Sous-Agent Délégué</th>
                  <th className="px-4 py-3 font-semibold">Rayon & Type</th>
                  <th className="px-4 py-3 font-semibold">Modules Autorisés</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                      <span>Chargement...</span>
                    </div>
                  </td>
                </tr>
              ) : activeTeamTab === "internal" ? (
                teamMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                      Aucun collaborateur interne configuré.
                    </td>
                  </tr>
                ) : (
                  teamMembers.map((member) => {
                    const isMemberSuperAdmin = member.role?.toUpperCase().includes("SUPER");
                    const isExpanded = expandedMemberId === member.id;
                    const posList = member.positions && member.positions.length > 0 ? member.positions : extractPositions(member);

                    return (
                      <Fragment key={member.id}>
                        <tr className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-3 font-medium text-white">
                            <div className="flex items-center space-x-2.5">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                                isMemberSuperAdmin
                                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                  : member.role?.toUpperCase().includes("FINANCE")
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  : member.role?.toUpperCase().includes("DB")
                                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                                  : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                              }`}>
                                {isMemberSuperAdmin ? <Crown size={16} /> : member.name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate max-w-[180px]">{member.name}</p>
                                <p className="text-[11px] text-gray-400 truncate max-w-[180px]">{member.email}</p>
                                {member.phoneNumber && (
                                  <p className="text-[10px] text-gray-500 mt-0.5">{member.phoneNumber}</p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {renderPositionBadges(member)}
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-300 max-w-[220px]">
                            {renderScopeDescription(member)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium bg-emerald-500/10 px-2 py-0.5 rounded-lg">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              Actif
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {isSuper && !isMemberSuperAdmin ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => {
                                    setEditingMember(member);
                                    setEditPositions(member.positions && member.positions.length > 0 ? member.positions : extractPositions(member));
                                  }}
                                  disabled={isUpdating}
                                  className="text-[11px] text-indigo-300 hover:text-white bg-indigo-500/20 hover:bg-indigo-500/30 px-2.5 py-1 rounded-lg border border-indigo-500/30 transition-all font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ShieldCheck size={12} />
                                  <span>Postes ({member.positions?.length || 1})</span>
                                </button>

                                <button
                                  onClick={() => handleRevokeRole(member.id, member.name)}
                                  disabled={isUpdating}
                                  title="Supprimer définitivement ce compte (Auth + BDD)"
                                  className="text-[11px] text-red-400 hover:text-white hover:bg-red-500/20 px-2 py-1 rounded-lg border border-red-500/30 transition-all font-medium cursor-pointer"
                                >
                                  Supprimer
                                </button>
                              </div>
                            ) : isMemberSuperAdmin ? (
                              <span className="inline-flex items-center gap-1 text-xs text-amber-400 font-semibold px-2.5 py-1 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                                <Crown size={12} /> Propriétaire Système
                              </span>
                            ) : null}
                          </td>
                        </tr>

                        {/* Accordion / Détail Déroulant des Postes */}
                        {isExpanded && (
                          <tr className="bg-indigo-950/20 border-b border-indigo-500/20">
                            <td colSpan={5} className="px-4 py-4">
                              <div className="bg-black/40 border border-indigo-500/20 rounded-xl p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                                    <Layers size={14} className="text-indigo-400" />
                                    <span>Attributions & Modules Détaillés ({posList.length} postes assignés à {member.name})</span>
                                  </h4>
                                  <button
                                    onClick={() => setExpandedMemberId(null)}
                                    className="text-[10px] text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>Replier</span>
                                    <ChevronUp size={11} />
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  {posList.map((pos) => {
                                    const def = ALL_STAFF_POSITIONS[pos];
                                    return (
                                      <div key={pos} className="bg-white/4 border border-white/8 rounded-xl p-3.5 space-y-2">
                                        <div className="flex items-center gap-1.5">
                                          <ShieldCheck size={14} className="text-indigo-400 shrink-0" />
                                          <span className="text-xs font-bold text-white">{def?.label || pos}</span>
                                        </div>
                                        <p className="text-[11px] text-gray-300 leading-relaxed">
                                          {def?.description}
                                        </p>
                                        <div className="pt-2 border-t border-white/5 flex flex-wrap gap-1">
                                          {def?.defaultPermissions?.slice(0, 4).map((p: string) => (
                                            <span key={p} className="text-[9px] font-mono text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/15">
                                              {p}
                                            </span>
                                          ))}
                                          {(def?.defaultPermissions?.length || 0) > 4 && (
                                            <span className="text-[9px] text-gray-500">+{def!.defaultPermissions.length - 4}</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )
              ) : (
                /* SUB-AGENTS TAB BODY */
                subSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-400">
                      Aucun sous-agent ou délégué fournisseur enregistré pour l'instant.
                    </td>
                  </tr>
                ) : (
                  subSuppliers.map((sub) => {
                    const isSubActive = sub.status === "active";
                    return (
                      <tr key={sub.id} className="hover:bg-white/5 transition-colors">
                        <td className="px-6 py-4 font-medium text-white">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center justify-center font-bold text-sm shrink-0">
                              {(sub.name || "A").slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-white">{sub.name}</p>
                              <p className="text-xs text-gray-400">{sub.email}</p>
                              {sub.phone && (
                                <p className="text-[11px] text-gray-500 mt-0.5">{sub.phone}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20 w-max">
                              <span>🏠</span>
                              <span className="capitalize">{sub.serviceAttached || "Immobilier"}</span>
                            </span>
                            <span className="text-[11px] text-gray-500">
                              Rattaché à un fournisseur partenaire
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-xs text-gray-300">
                          {sub.permissions && sub.permissions.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {sub.permissions.map((p: string) => (
                                <span key={p} className="px-2 py-0.5 bg-white/5 border border-white/10 rounded text-[11px] text-gray-300">
                                  {p.replace('/supplier/', '')}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-gray-500 italic">Accès standard délégué</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                            isSubActive 
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isSubActive ? "bg-emerald-400" : "bg-amber-400"}`} />
                            {isSubActive ? "Actif" : "Suspendu"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={async () => {
                                setIsUpdating(true);
                                try {
                                  await updateDoc(doc(db, "users", sub.id), {
                                    status: isSubActive ? "suspended" : "active"
                                  });
                                  setSuccessMessage("Statut du sous-agent mis à jour.");
                                } catch (err) {
                                  setErrorMessage("Erreur lors de la mise à jour.");
                                } finally {
                                  setIsUpdating(false);
                                }
                              }}
                              disabled={isUpdating}
                              className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-all ${
                                isSubActive
                                  ? "text-amber-400 border-amber-500/30 hover:bg-amber-500/10"
                                  : "text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                              }`}
                            >
                              {isSubActive ? "Suspendre" : "Activer"}
                            </button>

                            {isSuper && (
                              <button
                                onClick={async () => {
                                  const ok = await confirmDialog({ title: "Supprimer ce sous-agent", message: `Supprimer définitivement le sous-agent "${sub.name}" ?`, confirmLabel: "Supprimer", tone: "danger" }); if (!ok) return;
                                  setIsUpdating(true);
                                  try {
                                    const token = await auth.currentUser?.getIdToken();
                                    const res = await fetch("/api/users/delete", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                                      body: JSON.stringify({ uid: sub.id, email: sub.email || undefined })
                                    });
                                    const data = await res.json().catch(() => ({}));
                                    if (!res.ok) throw new Error(data.error || "Erreur lors de la suppression.");
                                    setSubSuppliers((prev) => prev.filter((item) => item.id !== sub.id));
                                    setSuccessMessage("Sous-agent supprimé définitivement.");
                                  } catch (err: any) {
                                    setErrorMessage(err?.message || "Erreur lors de la suppression.");
                                  } finally {
                                    setIsUpdating(false);
                                  }
                                }}
                                disabled={isUpdating}
                                className="text-xs text-red-400 hover:text-white hover:bg-red-500/20 px-2.5 py-1 rounded-lg border border-red-500/30 transition-all font-medium"
                              >
                                Supprimer
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )
              )}
            </tbody>
          </table>
        </div>

        {/* ── Mobile Team Cards (< md) ── */}
        <div className="md:hidden divide-y divide-white/5">
          {isLoading ? (
            <div className="p-8 text-center text-gray-400">
              <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs">Chargement...</p>
            </div>
          ) : activeTeamTab === "internal" ? (
            teamMembers.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-xs">
                Aucun collaborateur interne configuré.
              </div>
            ) : (
              teamMembers.map((member) => {
                const isMemberSuperAdmin = member.role?.toUpperCase().includes("SUPER");
                const posList = member.positions && member.positions.length > 0 ? member.positions : extractPositions(member);
                const isExpanded = expandedMemberId === member.id;

                return (
                  <div key={member.id} className="p-4 space-y-3 hover:bg-white/[0.02] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                          isMemberSuperAdmin
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                            : member.role?.toUpperCase().includes("FINANCE")
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : member.role?.toUpperCase().includes("DB")
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                            : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                        }`}>
                          {isMemberSuperAdmin ? <Crown size={16} /> : member.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-white text-sm truncate">{member.name}</p>
                          <p className="text-xs text-gray-400 truncate">{member.email}</p>
                          {member.phoneNumber && (
                            <p className="text-[11px] text-gray-500 mt-0.5">{member.phoneNumber}</p>
                          )}
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium bg-emerald-500/10 px-2 py-0.5 rounded-lg shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Actif
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {renderPositionBadges(member)}
                    </div>

                    <div className="text-[11px] text-gray-400 leading-relaxed bg-black/20 p-2.5 rounded-lg border border-white/5">
                      {renderScopeDescription(member)}
                    </div>

                    {isExpanded && (
                      <div className="bg-black/40 border border-indigo-500/20 rounded-xl p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[11px] font-bold text-white flex items-center gap-1.5">
                            <Layers size={13} className="text-indigo-400" />
                            <span>Postes & Permissions ({posList.length})</span>
                          </h4>
                          <button
                            onClick={() => setExpandedMemberId(null)}
                            className="text-[10px] text-gray-400 hover:text-white cursor-pointer"
                          >
                            Fermer ▲
                          </button>
                        </div>
                        <div className="space-y-2">
                          {posList.map((pos) => {
                            const def = ALL_STAFF_POSITIONS[pos];
                            return (
                              <div key={pos} className="bg-white/5 border border-white/10 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <ShieldCheck size={13} className="text-indigo-400 shrink-0" />
                                  <span className="text-[11px] font-bold text-white">{def?.label || pos}</span>
                                </div>
                                <p className="text-[10px] text-gray-300">
                                  {def?.description}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {isSuper && (
                      <div className="pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                        {!isMemberSuperAdmin ? (
                          <>
                            <button
                              onClick={() => {
                                setEditingMember(member);
                                setEditPositions(member.positions && member.positions.length > 0 ? member.positions : extractPositions(member));
                              }}
                              disabled={isUpdating}
                              className="text-xs text-indigo-300 hover:text-white bg-indigo-500/20 hover:bg-indigo-500/30 px-3 py-1.5 rounded-lg border border-indigo-500/30 transition-all font-medium flex items-center gap-1.5 cursor-pointer flex-1 justify-center"
                            >
                              <ShieldCheck size={13} />
                              <span>Gérer les Postes ({member.positions?.length || 1})</span>
                            </button>

                            <button
                              onClick={() => handleRevokeRole(member.id, member.name)}
                              disabled={isUpdating}
                              className="text-xs text-red-400 hover:text-white hover:bg-red-500/20 px-3 py-1.5 rounded-lg border border-red-500/30 transition-all font-medium cursor-pointer"
                            >
                              Supprimer
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center justify-center gap-1 text-[11px] text-amber-400 font-semibold px-2.5 py-1 bg-amber-500/10 border border-amber-500/20 rounded-lg w-full text-center">
                            <Crown size={12} /> Propriétaire Système (Intouchable)
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : (
            subSuppliers.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-xs">
                Aucun sous-agent ou délégué fournisseur enregistré.
              </div>
            ) : (
              subSuppliers.map((sub) => {
                const isSubActive = sub.status === "active";
                return (
                  <div key={sub.id} className="p-4 space-y-3 hover:bg-white/[0.02] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center justify-center font-bold text-sm shrink-0">
                          {(sub.name || "A").slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-white text-sm truncate">{sub.name}</p>
                          <p className="text-xs text-gray-400 truncate">{sub.email}</p>
                          {sub.phone && (
                            <p className="text-[11px] text-gray-500 mt-0.5">{sub.phone}</p>
                          )}
                        </div>
                      </div>

                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                        isSubActive 
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isSubActive ? "bg-emerald-400" : "bg-amber-400"}`} />
                        {isSubActive ? "Actif" : "Suspendu"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20">
                        <Building2 size={13} />
                        <span className="capitalize">{sub.serviceAttached || "Immobilier"}</span>
                      </span>
                    </div>

                    <div className="bg-black/20 p-2.5 rounded-lg border border-white/5 space-y-1">
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Modules autorisés :</p>
                      {sub.permissions && sub.permissions.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {sub.permissions.map((p: string) => (
                            <span key={p} className="px-2 py-0.5 bg-white/5 border border-white/10 rounded text-[10px] text-gray-300">
                              {p.replace('/supplier/', '')}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-500 text-xs italic">Accès standard délégué</span>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-end gap-2">
                      <button
                        onClick={async () => {
                          setIsUpdating(true);
                          try {
                            await updateDoc(doc(db, "users", sub.id), {
                              status: isSubActive ? "suspended" : "active"
                            });
                            setSuccessMessage("Statut du sous-agent mis à jour.");
                          } catch (err) {
                            setErrorMessage("Erreur lors de la mise à jour.");
                          } finally {
                            setIsUpdating(false);
                          }
                        }}
                        disabled={isUpdating}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-all ${
                          isSubActive
                            ? "text-amber-400 border-amber-500/30 hover:bg-amber-500/10"
                            : "text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                        }`}
                      >
                        {isSubActive ? "Suspendre" : "Activer"}
                      </button>

                      {isSuper && (
                        <button
                          onClick={async () => {
                            const ok = await confirmDialog({ title: "Supprimer ce sous-agent", message: `Supprimer définitivement le sous-agent "${sub.name}" ?`, confirmLabel: "Supprimer", tone: "danger" }); if (!ok) return;
                            setIsUpdating(true);
                            try {
                              const token = await auth.currentUser?.getIdToken();
                              const res = await fetch("/api/users/delete", {
                                method: "POST",
                                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                                body: JSON.stringify({ uid: sub.id, email: sub.email || undefined })
                              });
                              const data = await res.json().catch(() => ({}));
                              if (!res.ok) throw new Error(data.error || "Erreur lors de la suppression.");
                              setSubSuppliers((prev) => prev.filter((item) => item.id !== sub.id));
                              setSuccessMessage("Sous-agent supprimé définitivement.");
                            } catch (err: any) {
                              setErrorMessage(err?.message || "Erreur lors de la suppression.");
                            } finally {
                              setIsUpdating(false);
                            }
                          }}
                          disabled={isUpdating}
                          className="text-xs text-red-400 hover:text-white hover:bg-red-500/20 px-3 py-1.5 rounded-lg border border-red-500/30 transition-all font-medium"
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>
      </div>

      {/* Promote Existing User by Search */}
      {isSuper && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <UserCheck className="text-indigo-400" size={18} />
              <span>Promouvoir un utilisateur existant dans le Team</span>
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              Recherchez un compte déjà inscrit sur Rayon par son adresse email pour lui confier une fonction administrative (Finance, BDD, etc.).
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="email"
                required
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                placeholder="Email de l'utilisateur (ex: collaborateur@rayons.net)"
                className="w-full pl-10 pr-4 py-2.5 bg-black/30 border border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-white text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="px-6 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm rounded-xl transition-all disabled:opacity-50 shrink-0 flex items-center justify-center gap-2"
            >
              {isSearching ? "Recherche..." : "Rechercher"}
            </button>
          </form>

          {searchError && (
            <p className="text-xs text-red-400 flex items-center gap-1.5">
              <XCircle size={14} /> {searchError}
            </p>
          )}

          {searchedUser && (
            <div className="p-4 bg-white/5 border border-white/15 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-3">
              <div>
                <p className="font-bold text-white text-sm">{searchedUser.displayName || searchedUser.email}</p>
                <p className="text-xs text-gray-400">{searchedUser.email}</p>
                <p className="text-xs text-indigo-300 mt-1">Rôle actuel : <strong>{searchedUser.role || "CLIENT"}</strong></p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedPromotePositions[0] || "GESTIONNAIRE_ADMIN"}
                  onChange={(e: any) => setSelectedPromotePositions([e.target.value as StaffPosition])}
                  className="px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-500 [&>option]:bg-[#0F1D27]"
                >
                  <option value="SUB_ADMIN">Sous-Administrateur Général (Accès complet)</option>
                  <option value="GESTIONNAIRE_ADMIN">Gestionnaire Administratif & KYC</option>
                  <option value="RESPONSABLE_LOGISTIQUE">Responsable Logistique & Livraisons</option>
                  <option value="RESPONSABLE_FINANCIER">Responsable Financier & Caisse</option>
                  <option value="RESPONSABLE_CATALOGUE">Responsable Catalogue & Produits</option>
                  <option value="SUPPORT_CLIENT">Support Client & Réclamations</option>
                </select>
                <button
                  onClick={handlePromoteSearchedUser}
                  disabled={isUpdating}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg transition-colors shrink-0 cursor-pointer"
                >
                  {isUpdating ? "Enregistrement..." : "Attribuer la fonction"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pending Drivers Deletion Requests */}
      {pendingDrivers.length > 0 && (
        <div className="bg-orange-500/10 border border-orange-500/30 rounded-xl overflow-hidden">
          <div className="p-4 bg-orange-500/20 border-b border-orange-500/30 flex items-center gap-2 text-orange-300">
            <AlertTriangle size={18} />
            <h3 className="font-bold text-sm text-white">Demandes de suppression de livreurs en attente ({pendingDrivers.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-300">
              <thead className="text-xs uppercase bg-black/30 text-gray-400">
                <tr>
                  <th className="px-6 py-3 font-semibold">Livreur</th>
                  <th className="px-6 py-3 font-semibold">Demandeur</th>
                  <th className="px-6 py-3 font-semibold text-right">Décision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pendingDrivers.map((driver) => (
                  <tr key={driver.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-6 py-3 font-medium text-white">
                      <p>{driver.displayName || "Sans nom"}</p>
                      <p className="text-xs text-gray-400">{driver.email}</p>
                    </td>
                    <td className="px-6 py-3 text-xs text-gray-400">
                      {driver.supplierId === "admin" ? "Admin" : driver.supplierId}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        onClick={() => handleRejectDeletion(driver.id)}
                        disabled={isUpdating}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-gray-300 rounded-lg text-xs font-bold mr-2"
                      >
                        Refuser
                      </button>
                      <button
                        onClick={() => handleApproveDeletion(driver.id)}
                        disabled={isUpdating}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold"
                      >
                        Approuver la suppression
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}

      {/* Modal: Create New Collaborator */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-[#0F1D27] border border-white/10 rounded-xl overflow-hidden"
            >
              <div className="flex items-center justify-between p-6 border-b border-white/10 bg-[#0F1D27]">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <Users size={20} className="text-indigo-400" />
                    <span>Ajouter un Membre du Team</span>
                  </h2>
                  <p className="text-xs text-gray-400 mt-1">
                    Ce membre intégrera votre équipe administrative sans aucun abonnement commercial.
                  </p>
                </div>
                <button onClick={() => setIsCreateModalOpen(false)} className="text-gray-400 hover:text-white">
                  <X size={24} />
                </button>
              </div>

              <form onSubmit={handleCreateTeamMember} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-gray-300">Prénom</label>
                    <input
                      type="text"
                      required
                      value={newFirstName}
                      onChange={(e) => setNewFirstName(e.target.value)}
                      placeholder="Ex: Jean"
                      className="w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-gray-300">Nom</label>
                    <input
                      type="text"
                      required
                      value={newLastName}
                      onChange={(e) => setNewLastName(e.target.value)}
                      placeholder="Ex: Kabeya"
                      className="w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-300">Email professionnel</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Ex: finance@rayons.net ou collaborateur@gmail.com"
                    className="w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-300">Téléphone (Optionnel)</label>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Ex: +243 81 000 0000"
                    className="w-full px-3 py-2 bg-black/40 border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Role selection cards */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
                      Fonctions / Postes assignés (Cumulables) <span className="text-red-400">*</span>
                    </label>
                    <span className="text-[11px] text-indigo-400 font-medium">
                      {newPositions.length} poste{newPositions.length > 1 ? "s" : ""} sélectionné{newPositions.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">
                    Vous pouvez cocher une ou plusieurs fonctions pour ce collaborateur. Ses permissions seront automatiquement cumulées.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {ALL_POSITIONS_LIST.map((pos) => {
                      const def = ALL_STAFF_POSITIONS[pos];
                      const isSelected = newPositions.includes(pos);
                      return (
                        <div
                          key={pos}
                          onClick={() => {
                            if (isSelected) {
                              if (newPositions.length > 1) {
                                setNewPositions(newPositions.filter((p) => p !== pos));
                              }
                            } else {
                              setNewPositions([...newPositions, pos]);
                            }
                          }}
                          className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-2.5 ${
                            isSelected
                              ? "bg-indigo-500/20 border-indigo-500 text-white shadow-md shadow-indigo-500/10"
                              : "bg-white/5 border-white/10 text-gray-400 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="text-lg shrink-0 mt-0.5">{def.icon}</span>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-white truncate">{def.label}</p>
                              <p className="text-[11px] text-gray-400 line-clamp-2 mt-0.5">{def.description}</p>
                            </div>
                          </div>
                          <div className="shrink-0 mt-0.5">
                            {isSelected ? (
                              <CheckCircle2 size={16} className="text-indigo-400" />
                            ) : (
                              <div className="w-4 h-4 rounded-full border border-white/20" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 flex justify-end gap-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    disabled={isCreating}
                    className="px-4 py-2 text-gray-400 hover:text-white transition-colors text-sm"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl transition-all shadow-md disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    {isCreating ? "Création en cours..." : "Créer le compte Team"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Edition des Postes Cumulés d'un Membre */}
      <AnimatePresence>
        {editingMember && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0B151E] border border-white/10 rounded-xl w-full max-w-xl overflow-hidden"
            >
              <div className="p-5 border-b border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="text-indigo-400" />
                    <span>Attributions & Cumul de Postes</span>
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Collaborateur : <strong className="text-white">{editingMember.name}</strong> ({editingMember.email})
                  </p>
                </div>
                <button
                  onClick={() => setEditingMember(null)}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-xs text-gray-300">
                  Cochez ou décochez les fonctions de ce membre du Team. Une même personne peut cumuler plusieurs postes selon ses attributions au sein de la plateforme :
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_POSITIONS_LIST.map((pos) => {
                    const def = ALL_STAFF_POSITIONS[pos];
                    const isSelected = editPositions.includes(pos);
                    return (
                      <div
                        key={pos}
                        onClick={() => {
                          if (isSelected) {
                            if (editPositions.length > 1) {
                              setEditPositions(editPositions.filter((p) => p !== pos));
                            }
                          } else {
                            setEditPositions([...editPositions, pos]);
                          }
                        }}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-2.5 ${
                          isSelected
                            ? "bg-indigo-500/20 border-indigo-500 text-white shadow-md shadow-indigo-500/10"
                            : "bg-white/5 border-white/10 text-gray-400 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="text-lg shrink-0 mt-0.5">{def.icon}</span>
                          <div className="min-w-0">
                            <p className="font-bold text-xs text-white truncate">{def.label}</p>
                            <p className="text-[11px] text-gray-400 line-clamp-2 mt-0.5">{def.description}</p>
                          </div>
                        </div>
                        <div className="shrink-0 mt-0.5">
                          {isSelected ? (
                            <CheckCircle2 size={16} className="text-indigo-400" />
                          ) : (
                            <div className="w-4 h-4 rounded-full border border-white/20" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-4 flex justify-end gap-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setEditingMember(null)}
                    disabled={isUpdating}
                    className="px-4 py-2 text-gray-400 hover:text-white transition-colors text-sm cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveMemberPositions}
                    disabled={isUpdating}
                    className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl transition-all shadow-md disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    {isUpdating ? "Enregistrement..." : "Enregistrer les Attributions"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
