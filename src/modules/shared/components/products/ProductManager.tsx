"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Package, Plus, X, Search, Edit2, Trash2, Filter, Settings, 
  MapPin, Clock, Tag, ShoppingBag, Truck, Image as ImageIcon, Bot, Send, AlertCircle, CheckCircle, XCircle, TrendingUp,
  Shirt, Wifi, UtensilsCrossed, Building2
} from "lucide-react";
import { useProductAiAssistant, handleImageUploadShared } from "@/hooks/useProductAiAssistant";
import AiAssistantChat from "@/modules/shared/components/shared/AiAssistantChat";
import ImageUploadArea from "@/modules/shared/components/shared/ImageUploadArea";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase";
import { getSupplierType, SUPER_ADMIN_EMAILS } from "@/lib/permissions";
import { 
  collection, query, where, getDocs, addDoc, updateDoc, 
  deleteDoc, doc, serverTimestamp, orderBy, onSnapshot, limit 
} from "firebase/firestore";
import { useCurrency, CurrencyCode } from "@/context/CurrencyContext";
import { evaluateSupplierSubscription } from "@/lib/supplierSubscription";
import { Lock } from "lucide-react";
import PricingCurrencySelector from "@/modules/shared/components/pricing/PricingCurrencySelector";
import { optimizeImageToWebP } from "@/lib/imageOptimizer";
import ValidationSuccessView from "@/modules/shared/components/ui/ValidationSuccessView";
import { generateProductCode, getDisplayProductCode, normalizeProductCode } from "@/lib/productCode";
import toast from "react-hot-toast";
import { useConfirm, usePrompt } from "@/context/ConfirmContext";

interface ProductManagerProps {
  isAdmin: boolean;
}

export default function ProductManager({ isAdmin }: ProductManagerProps) {
  const { user, userData } = useAuth();
  const confirmDialog = useConfirm();
  const promptDialog = usePrompt();
  const activeSupplierId = userData?.parentSupplierId || user?.uid;
  const { formatPrice, currency, rates } = useCurrency();
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const subscriptionInfo = evaluateSupplierSubscription(userData);

  // Form State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryFileInputRef = useRef<HTMLInputElement>(null);
  const [galleryItems, setGalleryItems] = useState<Array<{ url: string; color: string }>>([]);
  const [isGalleryUploading, setIsGalleryUploading] = useState(false);

  const [inputCurrency, setInputCurrency] = useState<CurrencyCode>("USD");
  const [productTitle, setProductTitle] = useState("");
  const [productBrand, setProductBrand] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productPurchasePrice, setProductPurchasePrice] = useState("");
  const [productStock, setProductStock] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [productSizes, setProductSizes] = useState<string[]>([]);
  const [productColors, setProductColors] = useState<string[]>([]);
  const [productOptions, setProductOptions] = useState<string[]>([]);  // Pour Saveurs : "sans piment", "épicé", etc.
  const [sizeInput, setSizeInput] = useState("");
  const [colorInput, setColorInput] = useState("");
  const [optionInput, setOptionInput] = useState("");

  const {
    chatMessages,
    chatInput,
    setChatInput,
    isAiLoading,
    analyzeImage,
    handleSendMessage,
    resetChat
  } = useProductAiAssistant({
    onAiDataParsed: (autoFill) => {
      if (autoFill.title) {
        if (typeof autoFill.title === 'string') {
          setProductTitle(autoFill.title);
        } else {
          setProductTitle(autoFill.title.fr || autoFill.title.en || autoFill.title.français || "");
        }
      }
      if (autoFill.brand) setProductBrand(autoFill.brand);
      if (autoFill.category) setProductCategory(autoFill.category);
      if (autoFill.price) setProductPrice(autoFill.price);
      if (autoFill.purchasePrice) setProductPurchasePrice(autoFill.purchasePrice);
      if (autoFill.stock) setProductStock(autoFill.stock);
      if (autoFill.description) setProductDesc(autoFill.description);
    },
    apiEndpoint: '/api/ai/product-assistant'
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [validationSuccessMsg, setValidationSuccessMsg] = useState("");
  const [queuedProducts, setQueuedProducts] = useState<Array<{ payload: any; displayTitle: string; displayPrice: string; thumb: string }>>([]);
  const [fetchLimit, setFetchLimit] = useState(50);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [isBackfillingCodes, setIsBackfillingCodes] = useState(false);

  // Fetch products (pagination progressive pour 10 000+ produits)
  useEffect(() => {
    if (!user) return;
    setIsLoading(true);

    let unsubscribe = () => {};

    if (isAdmin) {
      const q = query(collection(db, "products"), orderBy("createdAt", "desc"), limit(fetchLimit));
      unsubscribe = onSnapshot(q, (snapshot) => {
        const fetchedProducts: any[] = [];
        snapshot.forEach((docSnap) => {
          fetchedProducts.push({ id: docSnap.id, ...docSnap.data() });
        });
        setProducts(fetchedProducts);
        setIsLoading(false);
      }, (error) => {
        console.error("Error fetching admin products:", error);
        setIsLoading(false);
      });
    } else {
      const q = query(collection(db, "products"), where("supplierId", "==", activeSupplierId), limit(fetchLimit));
      unsubscribe = onSnapshot(q, (snapshot) => {
        const prods: any[] = [];
        snapshot.forEach(docSnap => prods.push({ id: docSnap.id, ...docSnap.data() }));
        prods.sort((a, b) => {
          const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
          const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
          return timeB - timeA;
        });
        setProducts(prods);
        setIsLoading(false);
      }, (error) => {
        console.error("Error fetching supplier products:", error);
        setIsLoading(false);
      });
    }

    return () => {
      unsubscribe();
    };
  }, [user, isAdmin, activeSupplierId, fetchLimit]);

  const handleDirectCodeLookup = async () => {
    const clean = search.trim();
    if (!clean) return;
    setLookupLoading(true);
    setLookupMessage("");
    try {
      const token = await user?.getIdToken().catch(() => null);
      const res = await fetch(`/api/products/lookup?code=${encodeURIComponent(normalizeProductCode(clean))}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.item) {
        setLookupMessage(json?.error || "Aucun produit trouvé avec cet identifiant.");
        return;
      }
      const found = json.item;
      if (!isAdmin && found.supplierId !== activeSupplierId) {
        setLookupMessage("Ce numéro appartient à une autre boutique.");
        return;
      }
      setProducts((prev) => [found, ...prev.filter((p) => p.id !== found.id)]);
      setSelectedRayonFilter("all");
      setLookupMessage(`Produit trouvé : ${getDisplayProductCode(found)}`);
    } catch {
      setLookupMessage("Erreur réseau lors de la recherche par N° Produit.");
    } finally {
      setLookupLoading(false);
    }
  };

  const handleBackfillProductCodes = async () => {
    if (!isAdmin || isBackfillingCodes) return;
    setIsBackfillingCodes(true);
    setLookupMessage("");
    try {
      const token = await user?.getIdToken();
      const res = await fetch("/api/products/lookup", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json();
      setLookupMessage(json?.message || json?.error || "Opération terminée.");
    } catch {
      setLookupMessage("Erreur lors de la génération des codes.");
    } finally {
      setIsBackfillingCodes(false);
    }
  };

  const resetForm = (preserveCategoryAndCurrency = false) => {
    setEditingId(null);
    if (!preserveCategoryAndCurrency) {
      setInputCurrency("USD");
      setProductCategory("");
      setQueuedProducts([]);
    }
    setProductTitle("");
    setProductBrand("");
    setProductPrice("");
    setProductPurchasePrice("");
    setProductStock("");
    setProductDesc("");
    setProductSizes([]);
    setProductColors([]);
    setProductOptions([]);
    setSizeInput("");
    setColorInput("");
    setOptionInput("");
    setImagePreview(null);
    setImageFile(null);
    setGalleryItems([]);
    resetChat();
  };

  const openAddModal = () => {
    if (!isAdmin && subscriptionInfo.isBlocked) {
      toast.error("Votre compte est actuellement suspendu pour impayé de dépôt mensuel. Vous ne pouvez pas ajouter de nouveaux produits tant que votre compte n'est pas régularisé dans l'espace Finance.");
      return;
    }
    resetForm();
    const activeRayon = typeof window !== "undefined" ? localStorage.getItem("activeSupplierRayon") : null;
    if (activeRayon && (activeRayon === "mode" || activeRayon === "connect" || activeRayon === "immo" || activeRayon === "saveurs")) {
      setProductCategory(activeRayon);
    } else if (Array.isArray(userData?.assignedRayons) && userData.assignedRayons.length > 0) {
      setProductCategory(userData.assignedRayons[0]);
    } else if (userData) {
      const defaultType = getSupplierType(userData);
      setProductCategory(defaultType);
    }
    setIsModalOpen(true);
  };

  const openEditModal = (product: any) => {
    setEditingId(product.id);
    
    // Handle bilingual or string titles
    if (typeof product.title === 'object' && product.title !== null) {
      setProductTitle(product.title.fr || product.title.en || "");
    } else {
      setProductTitle(product.title as string || "");
    }
    
    setProductBrand(product.brand || "");
    if (product.inputCurrency) {
      setInputCurrency(product.inputCurrency);
      setProductPrice(product.originalInputPrice !== undefined ? String(product.originalInputPrice) : (product.price?.toString() || ""));
      setProductPurchasePrice(product.originalPurchasePrice !== undefined ? String(product.originalPurchasePrice) : (product.purchasePrice?.toString() || ""));
    } else {
      setInputCurrency("USD");
      setProductPrice(product.price?.toString() || "");
      setProductPurchasePrice(product.purchasePrice?.toString() || "");
    }
    setProductStock(product.stock?.toString() || "");
    setProductCategory(product.category || "");
    setProductDesc(product.description || "");
    setProductSizes(Array.isArray(product.sizes) ? product.sizes : []);
    setProductColors(Array.isArray(product.colors) ? product.colors : []);
    setProductOptions(Array.isArray(product.options) ? product.options : []);
    setImagePreview(product.image || product.imageUrl || (Array.isArray(product.images) ? product.images[0] : "") || "");
    if (Array.isArray(product.gallery) && product.gallery.length > 0) {
      setGalleryItems(product.gallery);
    } else if (Array.isArray(product.images) && product.images.length > 1) {
      setGalleryItems(product.images.map((url: string) => ({ url, color: "" })));
    } else {
      setGalleryItems([]);
    }
    setIsModalOpen(true);
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsGalleryUploading(true);
    try {
      const processed: Array<{ url: string; color: string }> = [];
      for (const file of files.slice(0, 12)) {
        const res = await optimizeImageToWebP(file, {
          maxWidth: 640,
          maxHeight: 640,
          quality: 0.74,
        });
        if (res?.dataUrl) {
          processed.push({ url: res.dataUrl, color: "" });
        }
      }
      setGalleryItems((prev) => {
        const combined = [...prev, ...processed].slice(0, 12);
        if (!imagePreview && combined.length > 0) {
          setImagePreview(combined[0].url);
        }
        return combined;
      });
    } catch (err) {
      console.error("Erreur compression galerie:", err);
    } finally {
      setIsGalleryUploading(false);
      if (galleryFileInputRef.current) {
        galleryFileInputRef.current.value = "";
      }
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleImageUploadShared(
      e,
      setImageFile,
      setImagePreview,
      analyzeImage,
      "Voici la photo de mon produit. Peux-tu l'analyser et m'aider à créer une bonne description ? Donne-moi aussi un titre bilingue (fr, en)."
    );
  };

  const buildCurrentProductPayload = () => {
    const normalizedCategory = (() => {
      const c = (productCategory || "").toLowerCase().trim();
      if (c.includes("mode") || c.includes("vetement") || c.includes("vêtement") || c.includes("habit") || c.includes("chaussure") || c.includes("accessoire")) return "mode";
      if (c.includes("connect") || c.includes("electr") || c.includes("électr") || c.includes("tech") || c.includes("telecom") || c.includes("télécom") || c.includes("phone")) return "connect";
      if (c.includes("saveur") || c.includes("resto") || c.includes("cuisine") || c.includes("ustensil") || c.includes("repas") || c.includes("food") || c.includes("plat")) return "saveurs";
      if (c.includes("immo")) return "immo";
      return c || "general";
    })();

    const rawPrice = parseFloat(productPrice);
    const rawPurchasePrice = parseFloat(productPurchasePrice);
    const parsedStock = parseInt(productStock || "0", 10);

    const fcRate = rates?.FC || 2850;
    const eurRate = rates?.EUR || 0.92;
    let canonicalPrice = 0;
    let canonicalPurchasePrice = 0;

    if (!isNaN(rawPrice) && rawPrice > 0) {
      if (inputCurrency === "FC") {
        canonicalPrice = Number((rawPrice / fcRate).toFixed(2));
      } else if (inputCurrency === "EUR") {
        canonicalPrice = Number((rawPrice / eurRate).toFixed(2));
      } else {
        canonicalPrice = rawPrice;
      }
    }

    if (!isNaN(rawPurchasePrice) && rawPurchasePrice > 0) {
      if (inputCurrency === "FC") {
        canonicalPurchasePrice = Number((rawPurchasePrice / fcRate).toFixed(2));
      } else if (inputCurrency === "EUR") {
        canonicalPurchasePrice = Number((rawPurchasePrice / eurRate).toFixed(2));
      } else {
        canonicalPurchasePrice = rawPurchasePrice;
      }
    }

    const cleanedGallery = galleryItems
      .filter((g) => g && typeof g.url === "string" && g.url.trim().length > 0)
      .map((g) => ({ url: g.url.trim(), color: (g.color || "").trim() }));

    const mainImg =
      imagePreview ||
      cleanedGallery[0]?.url ||
      "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=400";

    const allImages = Array.from(
      new Set([mainImg, ...cleanedGallery.map((g) => g.url)].filter(Boolean))
    );

    const galleryColorNames = cleanedGallery
      .map((g) => g.color)
      .filter((c) => c.length > 0);
    const mergedColors = Array.from(
      new Set([...productColors.filter(Boolean), ...galleryColorNames])
    );

    const productData: any = {
      title: { fr: productTitle.trim(), en: productTitle.trim() },
      category: normalizedCategory,
      rayon: normalizedCategory,
      price: canonicalPrice,
      purchasePrice: canonicalPurchasePrice,
      inputCurrency: inputCurrency,
      originalInputPrice: isNaN(rawPrice) ? 0 : rawPrice,
      originalPurchasePrice: isNaN(rawPurchasePrice) ? 0 : rawPurchasePrice,
      appliedExchangeRate: rates?.[inputCurrency] || 1,
      stock: isNaN(parsedStock) ? 0 : parsedStock,
      description: productDesc.trim(),
      image: mainImg,
      imageUrl: mainImg,
      images: allImages,
      gallery: cleanedGallery,
      sizes: productSizes.filter(Boolean),
      colors: mergedColors,
      options: productOptions.filter(Boolean),
    };

    if (productBrand.trim()) {
      productData.brand = productBrand.trim();
    }

    return {
      payload: productData,
      displayTitle: productTitle.trim(),
      displayPrice: `${isNaN(rawPrice) ? 0 : rawPrice} ${inputCurrency}`,
      thumb: mainImg,
    };
  };

  const handleAddToBatchQueue = () => {
    if (!productTitle.trim()) {
      toast.error("Veuillez renseigner au moins le titre de ce produit avant d'en ajouter un autre.");
      return;
    }
    if (!productCategory) {
      toast.error("Veuillez sélectionner un rayon pour ce produit.");
      return;
    }
    const item = buildCurrentProductPayload();
    setQueuedProducts((prev) => [...prev, item]);
    resetForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsProcessing(true);

    if (!isAdmin && subscriptionInfo.isBlocked) {
      toast.error("Action refusée : Votre compte est suspendu pour impayé. Veuillez régulariser votre dépôt.");
      setIsProcessing(false);
      return;
    }

    const hasCurrentFormFilled = productTitle.trim().length > 0;
    if (!hasCurrentFormFilled && queuedProducts.length === 0) {
      toast.error("Veuillez renseigner un titre pour le produit.");
      setIsProcessing(false);
      return;
    }

    try {
      const estimatePayloadBytes = (data: Record<string, any>) => new Blob([JSON.stringify(data)]).size;

      if (editingId) {
        const currentItem = buildCurrentProductPayload();
        if (estimatePayloadBytes(currentItem.payload) > 950_000) {
          toast.error("La taille totale des photos dépasse la limite de 950 Ko. Réduisez le nombre de photos ou utilisez des URLs externes.");
          setIsProcessing(false);
          return;
        }
        await updateDoc(doc(db, "products", editingId), {
          ...currentItem.payload,
          updatedAt: serverTimestamp(),
        });
        const savedTitle = currentItem.displayTitle;
        setIsModalOpen(false);
        resetForm();
        setValidationSuccessMsg(
          `Les modifications sur l'article "${savedTitle}" ont été enregistrées avec succès.`
        );
      } else {
        const itemsToPublish = [
          ...queuedProducts,
          ...(hasCurrentFormFilled ? [buildCurrentProductPayload()] : []),
        ];

        const oversizedItem = itemsToPublish.find((it) => estimatePayloadBytes(it.payload) > 950_000);
        if (oversizedItem) {
          toast.error(`Les photos de "${oversizedItem.displayTitle}" dépassent 950 Ko au total. Réduisez le nombre de photos ou utilisez des URLs externes.`);
          setIsProcessing(false);
          return;
        }

        const userEmail = (user.email || "").toLowerCase().trim();
        const isOfficialStore = isAdmin || Boolean(
          userData?.isOfficialAdminStore ||
          userData?.isAdminSupplier ||
          userData?.parentIsOfficialAdminStore ||
          SUPER_ADMIN_EMAILS.includes(userEmail)
        );

        for (const item of itemsToPublish) {
          const generatedCode = generateProductCode(item.payload.rayon || item.payload.category);
          await addDoc(collection(db, "products"), {
            ...item.payload,
            productCode: generatedCode,
            supplierId: activeSupplierId || user.uid,
            supplierName: isOfficialStore 
              ? (userData?.displayName || "Rayons Officiel (Admin)") 
              : (userData?.displayName || userData?.name || "Fournisseur"),
            supplierEmail: user.email || "",
            supplierRole: isOfficialStore ? "ADMIN" : (userData?.role || "SUPPLIER"),
            isAdminProduct: isOfficialStore,
            isOfficialRayons: isOfficialStore,
            isOfficialAdminStore: isOfficialStore,
            isVerified: isOfficialStore,
            ratingsCount: isOfficialStore ? 1 : 0,
            averageRating: isOfficialStore ? 5.0 : 0,
            status: isOfficialStore ? "Disponible" : "pending_approval",
            createdAt: serverTimestamp(),
          });
        }

        if (!isOfficialStore) {
          try {
            await addDoc(collection(db, "inapp_notifications"), {
              type: "admin_alert",
              title: itemsToPublish.length > 1 ? `${itemsToPublish.length} nouveaux produits à valider` : "Nouveau produit à valider",
              message: itemsToPublish.length > 1
                ? `Le fournisseur a soumis un lot de ${itemsToPublish.length} produits (${itemsToPublish.map((i) => i.displayTitle).slice(0, 3).join(", ")}).`
                : `Le fournisseur a ajouté un nouveau produit: ${itemsToPublish[0].displayTitle}. Veuillez l'examiner.`,
              time: Date.now(),
              link: "/admin/products",
              read: false,
              createdAt: serverTimestamp()
            });
          } catch (notifError) {
            console.warn("Error notifying admins:", notifError);
          }
        }

        const count = itemsToPublish.length;
        const firstTitle = itemsToPublish[0].displayTitle;
        setIsModalOpen(false);
        resetForm();
        setValidationSuccessMsg(
          count > 1
            ? `${count} produits ont été enregistrés et publiés dans le catalogue en une seule soumission !`
            : `L'article "${firstTitle}" a été enregistré et publié dans le catalogue.`
        );
      }
    } catch (error: any) {
      console.error("Erreur lors de la sauvegarde du produit", error);
      toast.error("Erreur lors de la sauvegarde : " + (error?.message || "Vérifiez vos permissions réseau."));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const ok = await confirmDialog({
      title: "Supprimer ce produit",
      message: "Voulez-vous vraiment supprimer ce produit ? Cette action est irréversible.",
      confirmLabel: "Supprimer",
      tone: "danger",
    });
    if (ok) {
      try {
        await deleteDoc(doc(db, "products", id));
        if (!isAdmin) {
          setProducts(products.filter(p => p.id !== id));
        }
        toast.success("Produit supprimé.");
      } catch (error) {
        console.error("Error deleting product", error);
        toast.error("Erreur lors de la suppression.");
      }
    }
  };

  const handleApproveProduct = async (id: string) => {
    if (!isAdmin) return;
    const ok = await confirmDialog({
      title: "Approuver le produit",
      message: "Approuver et publier ce produit sur la vitrine ?",
      confirmLabel: "Publier",
    });
    if (ok) {
      try {
        const prod = products.find(p => p.id === id);
        await updateDoc(doc(db, "products", id), {
          status: "Disponible",
          isAdminProduct: false,
          isOfficialRayons: false,
          approvedByAdmin: true,
          approvedAt: serverTimestamp(),
        });
        if (prod && prod.supplierId) {
          await addDoc(collection(db, "inapp_notifications"), {
            supplierId: prod.supplierId,
            type: "product",
            title: "Produit Publié",
            message: `Votre produit "${prod.name?.fr || prod.name || 'Produit'}" a été validé et est en ligne !`,
            time: Date.now(),
            link: "/supplier/products",
            read: false,
            createdAt: serverTimestamp()
          });
        }
        setValidationSuccessMsg(
          `Le produit "${prod?.title?.fr || prod?.title || prod?.name || "Sélectionné"}" a été validé et mis en ligne !`
        );
      } catch (error) {
        console.error("Error approving product", error);
        toast.error("Erreur lors de l'approbation.");
      }
    }
  };

  const handleRejectProduct = async (id: string) => {
    if (!isAdmin) return;
    const reason = await promptDialog({
      title: "Rejeter le produit",
      message: "Indiquez le motif de rejet (sera visible par le fournisseur) :",
      placeholder: "Ex: Photo floue, prix incorrect, informations incomplètes...",
      confirmLabel: "Rejeter",
    });
    if (reason !== null) {
      try {
        const prod = products.find(p => p.id === id);
        await updateDoc(doc(db, "products", id), {
          status: "REJECTED",
          rejectionReason: reason
        });
        if (prod && prod.supplierId) {
          await addDoc(collection(db, "inapp_notifications"), {
            supplierId: prod.supplierId,
            type: "product",
            title: "Produit Rejeté",
            message: `Votre produit "${prod.name?.fr || prod.name || 'Produit'}" a été rejeté. Motif : ${reason}`,
            time: Date.now(),
            link: "/supplier/products",
            read: false,
            createdAt: serverTimestamp()
          });
        }
        toast.success("Produit rejeté et fournisseur notifié.");
      } catch (error) {
        console.error("Error rejecting product", error);
        toast.error("Erreur lors du rejet.");
      }
    }
  };

  const handleCleanupOldProducts = async () => {
    if (!isAdmin) return;
    const ok = await confirmDialog({
      title: "Nettoyer les anciens produits",
      message: "ATTENTION : Cela va supprimer TOUS les produits dont le titre est dans l'ancien format (texte simple au lieu de bilingue). Continuer ?",
      confirmLabel: "Supprimer",
      tone: "danger",
    });
    if (ok) {
      setIsProcessing(true);
      try {
        let deletedCount = 0;
        for (const product of products) {
          if (typeof product.title === "string") {
            await deleteDoc(doc(db, "products", product.id));
            deletedCount++;
          }
        }
        toast.success(`${deletedCount} ancien(s) produit(s) supprimé(s) avec succès !`);
      } catch (error) {
        console.error("Erreur lors du nettoyage", error);
        toast.error("Erreur lors du nettoyage.");
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const getTitle = (titleObj: Record<string, string> | string | null | undefined) => {
    if (typeof titleObj === 'object' && titleObj !== null) {
      return titleObj.fr || titleObj.en || "Sans titre";
    }
    return titleObj || "Sans titre";
  };

  const [selectedRayonFilter, setSelectedRayonFilter] = useState<string>("all");
  const assignedRayons = (userData?.assignedRayons as string[]) || [];

  const getRayonBadge = (p: any) => {
    const cat = (p.category || "").toLowerCase();
    const ray = (p.rayon || "").toLowerCase();
    if (cat === "mode" || ray === "mode" || cat.includes("mode") || cat.includes("vetement") || cat.includes("habit") || cat.includes("chaussure")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#D4B08C]/15 text-[#D4B08C] border border-[#D4B08C]/30 uppercase tracking-wider">
          <Shirt size={12} /> Mode
        </span>
      );
    }
    if (cat === "connect" || ray === "connect" || cat.includes("connect") || cat.includes("electr") || cat.includes("tech") || cat.includes("telecom") || cat.includes("starlink")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#00B5A5]/15 text-[#00B5A5] border border-[#00B5A5]/30 uppercase tracking-wider">
          <Wifi size={12} /> Connect
        </span>
      );
    }
    if (cat === "saveurs" || ray === "saveurs" || cat.includes("saveur") || cat.includes("resto") || cat.includes("cuisine") || cat.includes("ustensil") || cat.includes("food") || cat.includes("boisson")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#FF6B35]/15 text-[#FF6B35] border border-[#FF6B35]/30 uppercase tracking-wider">
          <UtensilsCrossed size={12} /> Saveurs
        </span>
      );
    }
    if (cat === "immo" || ray === "immo") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#4C6EF5]/15 text-[#4C6EF5] border border-[#4C6EF5]/30 uppercase tracking-wider">
          <Building2 size={12} /> Immo
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-white/10 text-gray-300 border border-white/10 uppercase tracking-wider">
        {p.category || "Général"}
      </span>
    );
  };

  const filteredProducts = products.filter(p => {
    const title = getTitle(p.title).toLowerCase();
    const brand = (p.brand || "").toLowerCase();
    const code = getDisplayProductCode(p).toLowerCase();
    const pid = String(p.id || "").toLowerCase();
    const q = search.trim().toLowerCase();
    const normQ = normalizeProductCode(search).toLowerCase();
    const matchesSearch =
      !q ||
      title.includes(q) ||
      brand.includes(q) ||
      code.includes(q) ||
      code.includes(normQ) ||
      pid.includes(q);
    if (!matchesSearch) return false;

    if (selectedRayonFilter === "all") return true;

    if (selectedRayonFilter === "low_stock") {
      return (Number(p.stock) || 0) < 10;
    }

    const cat = (p.category || "").toLowerCase();
    const ray = (p.rayon || "").toLowerCase();

    if (selectedRayonFilter === "mode") {
      return cat === "mode" || ray === "mode" || cat.includes("mode") || cat.includes("vetement") || cat.includes("habit");
    }
    if (selectedRayonFilter === "connect") {
      return cat === "connect" || ray === "connect" || cat.includes("connect") || cat.includes("electr") || cat.includes("tech");
    }
    if (selectedRayonFilter === "saveurs") {
      return cat === "saveurs" || ray === "saveurs" || cat.includes("saveur") || cat.includes("resto") || cat.includes("cuisine") || cat.includes("ustensil") || cat.includes("food");
    }
    if (selectedRayonFilter === "immo") {
      return cat === "immo" || ray === "immo";
    }
    return cat === selectedRayonFilter;
  });

  const lowStockCount = products.filter(p => (Number(p.stock) || 0) < 10).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            {isAdmin ? "Gestion des Produits" : "Mes Produits & Logistique"}
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            {isAdmin ? "Gérez le catalogue complet de Rayons." : "Gérez votre catalogue d'articles, vos marques et le suivi logistique des stocks."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              onClick={handleCleanupOldProducts}
              disabled={isProcessing}
              className="bg-red-600/15 text-red-400 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-600 hover:text-white transition-colors whitespace-nowrap disabled:opacity-50 border border-red-600/30 cursor-pointer"
            >
              <Trash2 size={14} /> Nettoyer anciens
            </button>
          )}
          <button
            onClick={openAddModal}
            className={`${
              !isAdmin && subscriptionInfo.isBlocked 
                ? "bg-red-600/80 text-white cursor-not-allowed shadow-red-900/30" 
                : "bg-[#C7D300] hover:bg-[#b5c000] text-[#0F1D27] font-bold shadow-sm shadow-[#C7D300]/15 cursor-pointer"
            } px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-95`}
            title={!isAdmin && subscriptionInfo.isBlocked ? "Compte suspendu : Dépôt mensuel impayé" : undefined}
          >
            {!isAdmin && subscriptionInfo.isBlocked ? (
              <Lock size={14} />
            ) : (
              <Plus size={14} />
            )}
            <span>{!isAdmin && subscriptionInfo.isBlocked ? "Ajout verrouillé" : "Ajouter un produit"}</span>
          </button>
        </div>
      </div>

      {/* Quick Stats (Supplier Only or Admin) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-400">Total Produits</p>
            <p className="text-2xl font-bold text-white mt-1">{products.length}</p>
          </div>
          <div className="p-3 bg-[#C7D300]/10 text-[#C7D300] rounded-lg">
            <Package size={20} />
          </div>
        </div>
        {!isAdmin && (
          <div className={`border rounded-xl p-4 flex items-center justify-between transition-all ${
            lowStockCount > 0 
              ? "bg-red-500/15 border-red-500/40 text-red-200" 
              : "bg-white/5 border-white/10"
          }`}>
            <div>
              <p className="text-sm text-gray-300 font-medium">Rupture & Stock Faible (&lt; 10 pcs)</p>
              <p className={`text-2xl font-black mt-1 ${lowStockCount > 0 ? "text-red-400" : "text-white"}`}>
                {lowStockCount}
              </p>
              {lowStockCount > 0 && (
                <span className="text-[11px] text-red-300 font-semibold">Signal rouge actif</span>
              )}
            </div>
            <div className={`p-3 rounded-lg ${lowStockCount > 0 ? "bg-red-500/25 text-red-400" : "bg-orange-400/10 text-orange-400"}`}>
              <AlertCircle size={22} />
            </div>
          </div>
        )}
      </div>

      {/* Signal Rouge : Bannière Logistique Rupture / Stock critique (< 10 pièces) */}
      {!isAdmin && lowStockCount > 0 && (
        <div className="bg-red-950/50 border border-red-500/40 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-red-500 text-white rounded-lg shrink-0">
              <AlertCircle size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                <h3 className="text-base font-black text-white tracking-wide uppercase">
                  Signal Rouge Logistique : {lowStockCount} Produit(s) en Rupture ou Moins de 10 Pièces
                </h3>
              </div>
              <p className="text-xs text-red-200/90 mt-1">
                Le seuil de sécurité logistique est fixé à 10 pièces en magasin. Dès qu&apos;un article passe sous 10 unités, ce signal rouge vous avertit d&apos;un réapprovisionnement urgent pour éviter la rupture complète.
              </p>
            </div>
          </div>
          <button
            onClick={() => setSelectedRayonFilter("low_stock")}
            className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold transition-colors shrink-0 self-start sm:self-center uppercase tracking-wider cursor-pointer"
          >
            Filtrer les stocks critiques ({lowStockCount})
          </button>
        </div>
      )}

      {validationSuccessMsg ? (
        <ValidationSuccessView
          title="C'est fait !"
          message={validationSuccessMsg}
          badgeLabel="Catalogue & Produits Mis à Jour"
          onDone={() => setValidationSuccessMsg("")}
        />
      ) : (
      <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
            <div className="flex items-center gap-2 max-w-lg w-full">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input
                  type="text"
                  placeholder="Titre, marque ou N° Produit (ex: RY-C48291)..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (lookupMessage) setLookupMessage("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleDirectCodeLookup();
                    }
                  }}
                  className="w-full pl-10 pr-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-white text-sm transition-all"
                />
              </div>
              <button
                type="button"
                onClick={handleDirectCodeLookup}
                disabled={lookupLoading || !search.trim()}
                className="px-3.5 py-2 bg-[#C7D300] hover:bg-[#B5C000] disabled:opacity-40 text-[#0F1D27] text-xs font-extrabold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                title="Recherche directe sur toute la base (même parmi 10 000+ produits)"
              >
                {lookupLoading ? "Recherche..." : "Chercher N°"}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleBackfillProductCodes}
                  disabled={isBackfillingCodes}
                  className="hidden md:inline-flex px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  title="Attribuer un N° RY- à tous les anciens produits"
                >
                  {isBackfillingCodes ? "Génération..." : "Générer N° RY-"}
                </button>
              )}
            </div>
            {lookupMessage && (
              <p className="text-xs font-semibold text-[#C7D300]">{lookupMessage}</p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">

          {/* Multi-Rayon Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1.5 scrollbar-none">
            <button
              onClick={() => setSelectedRayonFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                selectedRayonFilter === "all"
                  ? "bg-white text-[#0F1D27] shadow-sm font-bold"
                  : "bg-white/5 text-gray-400 hover:text-white hover:bg-white/10"
              }`}
            >
              Tous ({products.length})
            </button>
            
            {!isAdmin && (
              <button
                onClick={() => setSelectedRayonFilter("low_stock")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  selectedRayonFilter === "low_stock"
                    ? "bg-red-600 text-white shadow-sm font-bold"
                    : lowStockCount > 0
                    ? "bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30"
                    : "bg-white/5 text-gray-400 hover:text-white hover:bg-white/10"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-red-500" /> Stock Critique (&lt; 10) {lowStockCount > 0 ? `(${lowStockCount})` : ''}
              </button>
            )}

            {(isAdmin || assignedRayons.includes("mode") || assignedRayons.length === 0) && (
              <button
                onClick={() => setSelectedRayonFilter("mode")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  selectedRayonFilter === "mode"
                    ? "bg-[#D4B08C] text-[#0F1D27] font-bold"
                    : "bg-white/5 text-gray-400 hover:text-[#D4B08C] hover:bg-[#D4B08C]/10"
                }`}
              >
                <Shirt size={13} /> Rayon Mode
              </button>
            )}

            {(isAdmin || assignedRayons.includes("connect") || assignedRayons.length === 0) && (
              <button
                onClick={() => setSelectedRayonFilter("connect")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  selectedRayonFilter === "connect"
                    ? "bg-[#00B5A5] text-white font-bold"
                    : "bg-white/5 text-gray-400 hover:text-[#00B5A5] hover:bg-[#00B5A5]/10"
                }`}
              >
                <Wifi size={13} /> Rayon Connect
              </button>
            )}

            {(isAdmin || assignedRayons.includes("saveurs") || assignedRayons.length === 0) && (
              <button
                onClick={() => setSelectedRayonFilter("saveurs")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  selectedRayonFilter === "saveurs"
                    ? "bg-[#FF6B35] text-white font-bold"
                    : "bg-white/5 text-gray-400 hover:text-[#FF6B35] hover:bg-[#FF6B35]/10"
                }`}
              >
                <UtensilsCrossed size={13} /> Rayon Saveurs
              </button>
            )}

            {(isAdmin || assignedRayons.includes("immo")) && (
              <button
                onClick={() => setSelectedRayonFilter("immo")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  selectedRayonFilter === "immo"
                    ? "bg-[#4C6EF5] text-white font-bold"
                    : "bg-white/5 text-gray-400 hover:text-[#4C6EF5] hover:bg-[#4C6EF5]/10"
                }`}
              >
                <Building2 size={13} /> Rayon Immo
              </button>
            )}
          </div>
          </div>
        </div>

        {/* Desktop Table (≥ md) — Compact Executive SaaS */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[720px] text-left border-collapse">
            <thead>
              <tr className="bg-white/[0.04] text-[10px] uppercase tracking-wider text-gray-400 font-semibold border-b border-white/[0.06]">
                <th className="px-3 py-2.5 w-12">Img</th>
                <th className="px-3 py-2.5">Produit &amp; N°</th>
                <th className="px-3 py-2.5">Rayon</th>
                <th className="px-3 py-2.5">Stock</th>
                <th className="px-3 py-2.5">Prix</th>
                <th className="px-3 py-2.5">Statut</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-xs text-gray-300 divide-y divide-white/[0.05]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500 text-xs">Chargement...</td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500 text-xs">
                    Aucun produit trouvé.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const stockNum = Number(product.stock ?? 0);
                  const isOwnAdminProduct = Boolean(
                    product.isOfficialAdminStore || product.isAdminProduct || product.supplierId === "admin"
                  );
                  const canSeePrivateInventory = !isAdmin || isOwnAdminProduct;
                  const isLowStock = canSeePrivateInventory && stockNum < 10;
                  const isOutOfStock = stockNum <= 0;

                  return (
                    <tr 
                      key={product.id} 
                      className={`hover:bg-white/[0.04] transition-colors group ${
                        isLowStock ? "bg-red-500/[0.03] border-l-2 border-l-red-500" : ""
                      }`}
                    >
                      <td className="px-3 py-2">
                        <div className="w-9 h-9 bg-white/5 rounded-lg overflow-hidden border border-white/10 flex items-center justify-center shrink-0">
                          {(product.image || product.imageUrl || product.images?.[0]) ? (
                            <img src={product.image || product.imageUrl || product.images?.[0]} alt="produit" className="w-full h-full object-cover" />
                          ) : (
                            <Package size={14} className="text-primary-light" />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 max-w-[280px]">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-white text-xs line-clamp-1">{getTitle(product.title)}</span>
                          <div className="flex items-center flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const code = getDisplayProductCode(product);
                                navigator.clipboard?.writeText(code).catch(() => {});
                                setLookupMessage(`Code copié : ${code}`);
                              }}
                              className="px-1.5 py-0.5 rounded bg-[#C7D300]/15 border border-[#C7D300]/30 text-[#C7D300] font-mono text-[9px] font-bold hover:bg-[#C7D300]/25 transition-colors cursor-pointer"
                              title="Cliquer pour copier le N° Produit"
                            >
                              {getDisplayProductCode(product)}
                            </button>
                            {product.brand && (
                              <span className="text-[10px] text-gray-400 truncate max-w-[110px]">
                                {product.brand}
                              </span>
                            )}
                            {isAdmin && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border truncate max-w-[120px] ${
                                  product.isOfficialAdminStore || product.isAdminProduct || product.supplierId === "admin"
                                    ? "bg-amber-500/10 text-amber-300 border-amber-500/25"
                                    : "bg-sky-500/10 text-sky-300 border-sky-500/25"
                                }`}
                              >
                                {product.isOfficialAdminStore || product.isAdminProduct || product.supplierId === "admin"
                                  ? "Boutique Admin"
                                  : (product.supplierName || product.supplierEmail || "Vendeur")}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="scale-90 origin-left inline-block">{getRayonBadge(product)}</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {!canSeePrivateInventory ? (
                          isOutOfStock ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                              Épuisé
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              Disponible
                            </span>
                          )
                        ) : isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/40">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                            Rupture (0)
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-500/15 text-red-300 border border-red-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                            {stockNum} pcs (bas)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {stockNum} pcs
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        <div className="flex flex-col">
                          <span className="font-bold text-white text-xs">{formatPrice(product.price)}</span>
                          {canSeePrivateInventory && product.purchasePrice !== undefined && Number(product.purchasePrice) > 0 && (
                            <span className="text-[10px] text-gray-400">
                              Cap. {formatPrice(product.purchasePrice)} ·{" "}
                              <span className={Number(product.price) - Number(product.purchasePrice) >= 0 ? "text-emerald-400 font-semibold" : "text-red-400 font-semibold"}>
                                {Number(product.price) - Number(product.purchasePrice) >= 0 ? "+" : ""}
                                {formatPrice(Number(product.price) - Number(product.purchasePrice))}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {product.status === "pending_approval" || product.status === "PENDING_APPROVAL" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25">
                            En attente
                          </span>
                        ) : product.status === "published" || product.status === "Disponible" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                            Publié
                          </span>
                        ) : product.status === "REJECTED" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/15 text-red-400 border border-red-500/25">
                            Rejeté
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/10 text-gray-300">
                            {product.status || "Brouillon"}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {isAdmin && (product.status !== "published" && product.status !== "Disponible") && (
                          <>
                            <button 
                              onClick={() => handleApproveProduct(product.id)}
                              title="Approuver et Publier"
                              className="inline-flex p-1.5 bg-white/5 text-amber-400 hover:text-white rounded-lg hover:bg-emerald-600 transition-colors mr-1 cursor-pointer"
                            >
                              <CheckCircle size={14} />
                            </button>
                            <button 
                              onClick={() => handleRejectProduct(product.id)}
                              title="Rejeter"
                              className="inline-flex p-1.5 bg-white/5 text-red-400 hover:text-white rounded-lg hover:bg-red-600 transition-colors mr-1 cursor-pointer"
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}
                        <button 
                          onClick={() => openEditModal(product)}
                          title="Modifier"
                          className="inline-flex p-1.5 bg-white/5 text-gray-400 hover:text-[#0F1D27] rounded-lg hover:bg-[#C7D300] transition-colors mr-1 cursor-pointer"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button 
                          onClick={() => handleDeleteProduct(product.id)}
                          title="Supprimer"
                          className="inline-flex p-1.5 bg-white/5 text-gray-400 hover:text-white rounded-lg hover:bg-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination progressive pour gérer 10 000+ produits sans ralentir l'écran */}
        {!isLoading && products.length >= fetchLimit && (
          <div className="p-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 bg-black/15">
            <p className="text-xs text-gray-400">
              Affichage des <strong className="text-white">{products.length}</strong> produits les plus récents. Utilisez <strong className="text-[#C7D300]">Chercher N°</strong> pour retrouver instantanément n&apos;importe quel article parmi 10 000+.
            </p>
            <button
              type="button"
              onClick={() => setFetchLimit((prev) => prev + 50)}
              className="px-4 py-2 bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Charger +50 produits
            </button>
          </div>
        )}

        {/* Mobile Product Cards (< md) */}
        <div className="md:hidden divide-y divide-white/5">
          {isLoading ? (
            <div className="p-8 text-center text-gray-500 font-medium">Chargement des produits...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-8 text-center text-gray-500 font-medium">Aucun produit trouvé.</div>
          ) : (
            filteredProducts.map((product) => {
              const stockNum = Number(product.stock ?? 0);
              const isLowStock = stockNum < 10;
              const isOutOfStock = stockNum <= 0;

              return (
                <div 
                  key={product.id}
                  className={`p-3.5 flex flex-col gap-3 transition-colors ${
                    isLowStock ? "bg-red-500/[0.04] border-l-4 border-l-red-500" : ""
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 bg-white/5 rounded-xl overflow-hidden border border-white/10 shrink-0 flex items-center justify-center">
                      {(product.image || product.imageUrl || product.images?.[0]) ? (
                        <img src={product.image || product.imageUrl || product.images?.[0]} alt="produit" className="w-full h-full object-cover" />
                      ) : (
                        <Package size={20} className="text-primary-light" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1.5">
                        <h4 className="text-sm font-semibold text-white line-clamp-2 leading-tight">
                          {getTitle(product.title)}
                        </h4>
                        <span className="shrink-0 scale-90 origin-top-right">{getRayonBadge(product)}</span>
                      </div>
                      <div className="flex items-center flex-wrap gap-1.5 mt-1">
                        <span className="px-1.5 py-0.5 rounded bg-[#C7D300]/15 border border-[#C7D300]/30 text-[#C7D300] font-mono text-[10px] font-bold">
                          {getDisplayProductCode(product)}
                        </span>
                        {product.brand && (
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider inline-flex items-center gap-1">
                            <Tag size={10} /> {product.brand}
                          </p>
                        )}
                      </div>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-base font-extrabold text-white">{formatPrice(product.price)}</span>
                        {product.purchasePrice !== undefined && Number(product.purchasePrice) > 0 && (
                          <span className={`text-[10px] font-semibold ${Number(product.price) - Number(product.purchasePrice) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            (Marge: {Number(product.price) - Number(product.purchasePrice) >= 0 ? "+" : ""}{formatPrice(Number(product.price) - Number(product.purchasePrice))})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs gap-2">
                    <div>
                      {isOutOfStock ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-red-500/25 text-red-300 border border-red-500/50">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                          Rupture (0 pc)
                        </span>
                      ) : isLowStock ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-red-500/20 text-red-400 border border-red-500/40">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                          Critique ({stockNum})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                          {stockNum} pcs
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isAdmin && (product.status !== "published" && product.status !== "Disponible") && (
                        <>
                          <button 
                            onClick={() => handleApproveProduct(product.id)}
                            title="Approuver"
                            className="p-1.5 bg-green-500/10 text-green-400 rounded-lg hover:bg-green-500 hover:text-white transition-colors"
                          >
                            <CheckCircle size={15} />
                          </button>
                          <button 
                            onClick={() => handleRejectProduct(product.id)}
                            title="Rejeter"
                            className="p-1.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500 hover:text-white transition-colors"
                          >
                            <XCircle size={15} />
                          </button>
                        </>
                      )}
                      <button 
                        onClick={() => openEditModal(product)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-blue-600 text-white rounded-lg text-xs font-semibold transition-colors"
                      >
                        <Edit2 size={12} />
                        <span>Modifier</span>
                      </button>
                      <button 
                        onClick={() => handleDeleteProduct(product.id)}
                        className="p-1.5 bg-red-500/10 hover:bg-red-600 text-red-400 hover:text-white rounded-lg transition-colors"
                        title="Supprimer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}

      {/* Create / Edit Product Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="w-full max-w-2xl bg-[#0F1D27] border border-white/10 rounded-xl flex flex-col max-h-[90vh] my-4"
            >
              <div className="flex items-center justify-between p-5 border-b border-white/10 shrink-0 bg-[#0F1D27]">
                <h2 className="text-xl font-semibold text-white">
                  {editingId ? "Modifier le produit" : "Ajouter un produit"}
                </h2>
                <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white transition-colors">
                  <X size={24} />
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="p-4 space-y-5 overflow-y-auto scrollbar-hide">
                {/* Lot multi-produits en attente de publication */}
                {!editingId && queuedProducts.length > 0 && (
                  <div className="p-3 bg-[#C7D300]/10 border border-[#C7D300]/30 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#C7D300] flex items-center gap-1.5">
                        <Package size={13} /> {queuedProducts.length} produit{queuedProducts.length > 1 ? "s" : ""} prêt{queuedProducts.length > 1 ? "s" : ""} dans ce lot
                      </span>
                      <button
                        type="button"
                        onClick={() => setQueuedProducts([])}
                        className="text-[11px] text-gray-400 hover:text-red-400 underline cursor-pointer"
                      >
                        Vider le lot
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {queuedProducts.map((qp, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                        >
                          <img src={qp.thumb} alt={qp.displayTitle} className="w-6 h-6 rounded object-cover shrink-0" />
                          <span className="max-w-[140px] truncate font-medium">{qp.displayTitle}</span>
                          <span className="text-[#C7D300] font-bold">{qp.displayPrice}</span>
                          <button
                            type="button"
                            onClick={() => setQueuedProducts((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-gray-400 hover:text-red-400 ml-0.5 cursor-pointer"
                            title="Retirer du lot"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {/* Image Upload Area */}
                <ImageUploadArea
                  imagePreview={imagePreview}
                  fileInputRef={fileInputRef}
                  handleImageUpload={handleImageUpload}
                  onClear={() => {
                    setImagePreview(null);
                    setImageFile(null);
                    resetChat();
                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }
                  }}
                  onUrlChange={(url) => setImagePreview(url)}
                />

                {/* ── Galerie Multi-Photos & Variantes de Couleur ── */}
                <div className="p-4 bg-white/5 border border-white/10 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <ImageIcon size={16} className="text-[#C7D300]" />
                        <span>Photos supplémentaires & Couleurs ({galleryItems.length}/12)</span>
                      </h3>
                      <p className="text-[11px] text-gray-400">
                        Ajoutez jusqu&apos;à 12 photos pour un même produit (angles différents, modèles ou couleurs : Noir, Blanc, Bleu, Or...)
                      </p>
                    </div>

                    <input
                      ref={galleryFileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleGalleryUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isGalleryUploading || galleryItems.length >= 12}
                      onClick={() => galleryFileInputRef.current?.click()}
                      className="px-3.5 py-2 bg-[#C7D300]/15 hover:bg-[#C7D300]/25 text-[#C7D300] border border-[#C7D300]/30 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Plus size={14} />
                      <span>{isGalleryUploading ? "Compression WebP..." : "Ajouter des photos"}</span>
                    </button>
                  </div>

                  {galleryItems.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {galleryItems.map((item, idx) => {
                        const isMain = imagePreview === item.url;
                        return (
                          <div
                            key={idx}
                            className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all ${
                              isMain
                                ? "bg-[#C7D300]/10 border-[#C7D300]/40"
                                : "bg-black/25 border-white/10"
                            }`}
                          >
                            <img
                              src={item.url}
                              alt={`Variante ${idx + 1}`}
                              className="w-14 h-14 rounded-lg object-cover border border-white/10 shrink-0 bg-black/40"
                            />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <input
                                type="text"
                                value={item.color}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setGalleryItems((prev) =>
                                    prev.map((g, i) => (i === idx ? { ...g, color: val } : g))
                                  );
                                }}
                                placeholder="Couleur / Modèle (ex: Noir, Bleu...)"
                                className="w-full px-2.5 py-1 bg-black/40 border border-white/15 rounded-md text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#C7D300]"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setImagePreview(item.url)}
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded transition-colors ${
                                    isMain
                                      ? "bg-[#C7D300] text-[#0F1D27]"
                                      : "bg-white/10 text-gray-300 hover:bg-white/20"
                                  }`}
                                >
                                  {isMain ? "Photo principale" : "Définir principale"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGalleryItems((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-gray-400 hover:text-red-400 text-xs font-bold px-1.5 py-0.5"
                                  title="Supprimer cette photo"
                                >
                                  Supprimer
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* AI Chat Assistant */}
                {imageFile && (
                  <AiAssistantChat 
                    title="Assistant IA Rayon"
                    chatMessages={chatMessages}
                    chatInput={chatInput}
                    setChatInput={setChatInput}
                    isAiLoading={isAiLoading}
                    handleSendMessage={handleSendMessage}
                  />
                )}

                {/* Form Fields: Titre & Marque */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-300">Titre du produit</label>
                    <input
                      type="text"
                      required={queuedProducts.length === 0}
                      value={productTitle}
                      onChange={(e) => setProductTitle(e.target.value)}
                      placeholder="Ex: Routeur Starlink Gen 3"
                      className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-300">Marque / Fabricant</label>
                    <input
                      type="text"
                      value={productBrand}
                      onChange={(e) => setProductBrand(e.target.value)}
                      placeholder="Ex: Starlink, Apple, Nike..."
                      className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-white"
                    />
                  </div>
                </div>

                {/* Sélecteur de Devise & Taux de Change pour la Soumission */}
                <PricingCurrencySelector
                  inputCurrency={inputCurrency}
                  setInputCurrency={setInputCurrency}
                  rates={rates}
                  description="Indiquez vos prix dans la devise de votre choix. Le catalogue client s'ajustera automatiquement en direct."
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-300">
                      Prix d'achat (Capital : {inputCurrency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={productPurchasePrice}
                      onChange={(e) => setProductPurchasePrice(e.target.value)}
                      placeholder={inputCurrency === "FC" ? "Ex: 28500" : inputCurrency === "EUR" ? "Ex: 45.00" : "Ex: 120.00"}
                      className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-white"
                    />
                    <div className="text-[11px] text-gray-400 min-h-[16px]">
                      {productPurchasePrice && !isNaN(parseFloat(productPurchasePrice)) ? (
                        inputCurrency === "FC" ? (
                          <span className="text-[#C7D300]">≈ ${(parseFloat(productPurchasePrice) / (rates?.FC || 2850)).toFixed(2)} USD</span>
                        ) : inputCurrency === "USD" ? (
                          <span className="text-[#C7D300]">≈ {Math.round(parseFloat(productPurchasePrice) * (rates?.FC || 2850)).toLocaleString("fr-FR")} FC</span>
                        ) : (
                          <span className="text-[#C7D300]">≈ ${(parseFloat(productPurchasePrice) / (rates?.EUR || 0.92)).toFixed(2)} USD</span>
                        )
                      ) : (
                        <span>Capital investi / pièce</span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-300">
                      Prix de vente (Client : {inputCurrency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      required={queuedProducts.length === 0}
                      value={productPrice}
                      onChange={(e) => setProductPrice(e.target.value)}
                      placeholder={inputCurrency === "FC" ? "Ex: 57000" : inputCurrency === "EUR" ? "Ex: 75.00" : "Ex: 199.99"}
                      className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-white"
                    />
                    <div className="text-[11px] text-gray-400 min-h-[16px] space-y-1.5">
                      {productPrice && !isNaN(parseFloat(productPrice)) ? (
                        inputCurrency === "FC" ? (
                          <span className="text-[#C7D300] font-semibold">≈ ${(parseFloat(productPrice) / (rates?.FC || 2850)).toFixed(2)} USD</span>
                        ) : inputCurrency === "USD" ? (
                          <>
                            <span className="text-[#C7D300] font-semibold block">
                              ≈ {Math.round(parseFloat(productPrice) * (rates?.FC || 2850)).toLocaleString("fr-FR")} FC
                            </span>
                            {parseFloat(productPrice) >= 5000 && (
                              <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 flex items-center justify-between gap-2">
                                <span className="text-[10px] leading-snug">
                                  Montant très élevé en <strong>USD</strong>. Vouliez-vous saisir en <strong>FC</strong> ?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setInputCurrency("FC")}
                                  className="px-2 py-1 rounded bg-[#C7D300] text-[#0F1D27] text-[10px] font-extrabold whitespace-nowrap cursor-pointer"
                                >
                                  Basculer en FC
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-[#C7D300] font-semibold">≈ ${(parseFloat(productPrice) / (rates?.EUR || 0.92)).toFixed(2)} USD</span>
                        )
                      ) : (
                        <span>Prix public en magasin</span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-gray-300">Quantité stock</label>
                      {parseInt(productStock || "0") < 10 && (
                        <span className="text-[11px] font-bold text-red-400 flex items-center gap-1 bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20">
                          <AlertCircle size={12} />
                          {parseInt(productStock || "0") <= 0 ? "Rupture" : "< 10 pcs"}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-2">
                      <button 
                        type="button" 
                        onClick={() => setProductStock(String(Math.max(0, parseInt(productStock || "0") - 1)))}
                        className="p-2 bg-black/20 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-white"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        required={queuedProducts.length === 0}
                        min="0"
                        value={productStock}
                        onChange={(e) => setProductStock(e.target.value)}
                        placeholder="0"
                        className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-white text-center"
                      />
                      <button 
                        type="button" 
                        onClick={() => setProductStock(String(parseInt(productStock || "0") + 1))}
                        className="p-2 bg-black/20 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-white"
                      >
                        +
                      </button>
                    </div>
                    {parseInt(productStock || "0") < 10 && (
                      <p className="text-[10px] text-red-400 font-medium mt-1">
                        Moins de 10 pièces : alerte rouge activée.
                      </p>
                    )}
                  </div>
                </div>

                {/* Calculateur de rentabilité & Comptabilité automatique */}
                {parseFloat(productPrice) > 0 && parseFloat(productPurchasePrice) > 0 && (
                  <div className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    parseFloat(productPrice) >= parseFloat(productPurchasePrice)
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-red-500/10 border-red-500/30 text-red-300"
                  }`}>
                    <div className="flex items-center gap-2">
                      <TrendingUp size={16} className={parseFloat(productPrice) >= parseFloat(productPurchasePrice) ? "text-emerald-400" : "text-red-400"} />
                      <span>
                        <strong>Marge brute (Intérêt net) :</strong>{" "}
                        {(parseFloat(productPrice) - parseFloat(productPurchasePrice)).toFixed(2)} {currency}{" "}
                        ({(((parseFloat(productPrice) - parseFloat(productPurchasePrice)) / parseFloat(productPrice)) * 100).toFixed(1)}%)
                      </span>
                    </div>
                    <span className="text-gray-300">
                      <strong>Capital investi :</strong> {parseFloat(productPurchasePrice).toFixed(2)} {currency} / unité
                    </span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-300">Rayon / Catégorie de publication</label>
                  <select required={queuedProducts.length === 0} value={productCategory} onChange={(e) => setProductCategory(e.target.value)} className="w-full px-4 py-2.5 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-white appearance-none text-sm font-medium">
                    <option className="bg-[#1a1a1a]" value="">Sélectionner un rayon</option>
                    <option className="bg-[#1a1a1a]" value="mode">Rayon Mode (Vêtements, Chaussures &amp; Accessoires)</option>
                    <option className="bg-[#1a1a1a]" value="connect">Rayon Connect (Électronique, Starlink, Télécom)</option>
                    <option className="bg-[#1a1a1a]" value="saveurs">Rayon Saveurs (Restaurants, Plats de chef &amp; Ustensiles)</option>
                    <option className="bg-[#1a1a1a]" value="immo">Rayon Immo (Immobilier &amp; Résidences)</option>
                    <option className="bg-[#1a1a1a]" value="general">Général (Divers)</option>
                  </select>
                </div>

                {/* ── Variantes : Tailles & Couleurs (Mode/Connect) ou Options (Saveurs) ── */}
                {(productCategory === "mode" || productCategory === "connect") && (
                  <div className="space-y-3 p-4 bg-white/5 rounded-xl border border-white/10">
                    <p className="text-sm font-semibold text-white">Variantes disponibles</p>
                    {/* Tailles */}
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-gray-400">Tailles (ex: XS, S, M, L, XL, 42, 44...)</label>
                      <div className="flex gap-2">
                        <input
                          type="text" value={sizeInput} onChange={e => setSizeInput(e.target.value)}
                          onKeyDown={e => { if ((e.key === 'Enter' || e.key === ',') && sizeInput.trim()) { e.preventDefault(); setProductSizes(s => [...new Set([...s, sizeInput.trim().toUpperCase()])]) ; setSizeInput(''); } }}
                          placeholder="Taper une taille + Entrée"
                          className="flex-1 px-3 py-1.5 bg-black/20 border border-white/10 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <button type="button" onClick={() => { if (sizeInput.trim()) { setProductSizes(s => [...new Set([...s, sizeInput.trim().toUpperCase()])]); setSizeInput(''); } }}
                          className="px-3 py-1.5 bg-primary/20 hover:bg-primary/30 text-white rounded-lg text-xs font-bold transition-all">+</button>
                      </div>
                      {productSizes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {productSizes.map(s => (
                            <span key={s} className="flex items-center gap-1 px-2 py-0.5 bg-white/10 text-white text-xs rounded-md font-medium">
                              {s}
                              <button type="button" onClick={() => setProductSizes(prev => prev.filter(x => x !== s))} className="text-gray-400 hover:text-red-400 transition-colors">×</button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {/* Couleurs */}
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-gray-400">Couleurs (ex: Noir, Blanc, Rouge...)</label>
                      <div className="flex gap-2">
                        <input
                          type="text" value={colorInput} onChange={e => setColorInput(e.target.value)}
                          onKeyDown={e => { if ((e.key === 'Enter' || e.key === ',') && colorInput.trim()) { e.preventDefault(); setProductColors(s => [...new Set([...s, colorInput.trim()])]); setColorInput(''); } }}
                          placeholder="Taper une couleur + Entrée"
                          className="flex-1 px-3 py-1.5 bg-black/20 border border-white/10 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <button type="button" onClick={() => { if (colorInput.trim()) { setProductColors(s => [...new Set([...s, colorInput.trim()])]); setColorInput(''); } }}
                          className="px-3 py-1.5 bg-primary/20 hover:bg-primary/30 text-white rounded-lg text-xs font-bold transition-all">+</button>
                      </div>
                      {productColors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {productColors.map(c => (
                            <span key={c} className="flex items-center gap-1 px-2 py-0.5 bg-white/10 text-white text-xs rounded-md font-medium">
                              {c}
                              <button type="button" onClick={() => setProductColors(prev => prev.filter(x => x !== c))} className="text-gray-400 hover:text-red-400 transition-colors">×</button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {productCategory === "saveurs" && (
                  <div className="space-y-2 p-4 bg-[#FF6B35]/5 rounded-xl border border-[#FF6B35]/20">
                    <p className="text-sm font-semibold text-white">Options / Personnalisations</p>
                    <label className="text-xs font-medium text-gray-400">Exemples : Sans piment, Épicé, Sauce à part, Végétarien...</label>
                    <div className="flex gap-2">
                      <input
                        type="text" value={optionInput} onChange={e => setOptionInput(e.target.value)}
                        onKeyDown={e => { if ((e.key === 'Enter' || e.key === ',') && optionInput.trim()) { e.preventDefault(); setProductOptions(s => [...new Set([...s, optionInput.trim()])]); setOptionInput(''); } }}
                        placeholder="Option + Entrée"
                        className="flex-1 px-3 py-1.5 bg-black/20 border border-[#FF6B35]/20 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#FF6B35]"
                      />
                      <button type="button" onClick={() => { if (optionInput.trim()) { setProductOptions(s => [...new Set([...s, optionInput.trim()])]); setOptionInput(''); } }}
                        className="px-3 py-1.5 bg-[#FF6B35]/20 hover:bg-[#FF6B35]/30 text-[#FF6B35] rounded-lg text-xs font-bold transition-all">+</button>
                    </div>
                    {productOptions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {productOptions.map(o => (
                          <span key={o} className="flex items-center gap-1 px-2 py-0.5 bg-[#FF6B35]/10 text-[#FF6B35] text-xs rounded-md font-medium border border-[#FF6B35]/20">
                            {o}
                            <button type="button" onClick={() => setProductOptions(prev => prev.filter(x => x !== o))} className="text-[#FF6B35]/60 hover:text-red-400 transition-colors">×</button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-300">Description</label>
                  <textarea
                    rows={4}
                    value={productDesc}
                    onChange={(e) => setProductDesc(e.target.value)}
                    placeholder="Décrivez votre produit en détail..."
                    className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-white"
                  ></textarea>
                </div>

                <div className="pt-4 flex flex-wrap items-center justify-end gap-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer"
                  >
                    Annuler
                  </button>
                  {!editingId && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={handleAddToBatchQueue}
                      className="px-3.5 py-1.5 bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Ajouter un autre produit</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="px-4 py-1.5 bg-[#C7D300] hover:bg-[#b5c000] text-[#0F1D27] text-xs font-bold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isProcessing
                      ? "Enregistrement..."
                      : editingId
                      ? "Sauvegarder les modifications"
                      : queuedProducts.length > 0
                      ? `Publier le lot (${queuedProducts.length + (productTitle.trim() ? 1 : 0)} produits)`
                      : isAdmin
                      ? "Sauvegarder le produit"
                      : "Publier le produit"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
