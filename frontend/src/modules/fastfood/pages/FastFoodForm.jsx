import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

import { Button } from '@/shared/components/button';
import { Input } from '@/shared/components/input';
import { Textarea } from '@/shared/components/textarea';
import { Label } from '@/shared/components/label';
import { toast as toastify } from 'react-toastify';
import ChangesDialog from '@/shared/components/changes-dialog';
import { resolveImageUrl } from '@/utils/imageUtils';
import { fastFoodService } from '@/modules/fastfood/services/fastFoodService';
import api, { productApi, adminApi } from '@/shared/services/api';
import { useCategories } from '@/contexts/CategoriesContext';
import { FaArrowLeft, FaSave, FaSpinner, FaUpload, FaTimes, FaCheck, FaCloudUploadAlt, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import { Utensils, Clock, Shield } from 'lucide-react';
import SystemFeedbackModal from '@/shared/components/SystemFeedbackModal';
import CustomDialog from '@/shared/components/CustomDialog';
import {
  Dialog as UIDialog,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogFooter as UIDialogFooter,
  DialogHeader as UIDialogHeader,
  DialogTitle as UIDialogTitle,
} from '@/shared/components/dialog';
import useAutoSave from '@/hooks/useAutoSave'; // Import AutoSave hook
import AutoSaveIndicator from '@/shared/components/AutoSaveIndicator';
import { recursiveParse, ensureArray, ensureObject } from '@/utils/parsingUtils';

const DEFAULT_SCHEDULE = [
  { day: 'Monday', available: true, from: '08:00', to: '22:00' },
  { day: 'Tuesday', available: true, from: '08:00', to: '22:00' },
  { day: 'Wednesday', available: true, from: '08:00', to: '22:00' },
  { day: 'Thursday', available: true, from: '08:00', to: '22:00' },
  { day: 'Friday', available: true, from: '08:00', to: '22:00' },
  { day: 'Saturday', available: true, from: '08:00', to: '22:00' },
  { day: 'Sunday', available: true, from: '08:00', to: '22:00' },
  { day: 'All Days', available: true, from: '08:00', to: '22:00' }
];

const FastFoodForm = ({
  id: propId,
  mode = 'create',
  onCancel,
  onSuccess,
  onEdit,
  isSellerContext: isSellerContextProp = false,
  listMode = false,
  product: initialProduct = null,
  onAfterSave,
  apiType = 'fastfood', // [apiType]: 'fastfood' (default) or 'product' (when used from ProductForm)
  forcedVendorId // Prop for administrative creation on behalf of a vendor
}) => {
  const { id: paramId } = useParams();
  // ROBUST FIX: Check propId, paramId, AND initialProduct.id
  const id = propId || paramId || initialProduct?.id;
  const navigate = useNavigate();
  const location = useLocation();
  const isViewMode = mode === 'view' || location.pathname.includes('/view/');
  const isEditMode = mode === 'edit' || !!id || location.pathname.includes('/edit/');

  console.log('🍔 FastFoodForm INITIALIZE:', {
    id,
    derivedFrom: { propId, paramId, initialProductId: initialProduct?.id },
    mode,
    isViewMode,
    hasInitialProduct: !!initialProduct,
    initialProductKeys: initialProduct ? Object.keys(initialProduct) : [],
    initialProductItemType: initialProduct?.itemType,
    propId,
    paramId,
    hasOnSuccess: !!onSuccess,
    hasOnAfterSave: !!onAfterSave,
    hasOnCancel: !!onCancel
  });

  // Track mode changes to prevent auto-submission
  useEffect(() => {
    if (previousModeRef.current !== mode) {
      console.log('🔄 Mode transition detected:', { from: previousModeRef.current, to: mode });
      modeTransitionRef.current = true;
      previousModeRef.current = mode;

      // Clear the flag after 500ms
      const timer = setTimeout(() => {
        modeTransitionRef.current = false;
        console.log('✅ Mode transition guard cleared');
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [mode]);

  const [showModal, setShowModal] = useState(false);
  const [modalConfig, setModalConfig] = useState({ type: 'success', title: '', description: '' });
  const [savedItem, setSavedItem] = useState(null);
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [validationError, setValidationError] = useState(null); // { title, description, scrollToId? }
  const [showVariantsSection, setShowVariantsSection] = useState(false);
  const [showNutritionSection, setShowNutritionSection] = useState(false);
  const [showAdvancedDeliverySection, setShowAdvancedDeliverySection] = useState(false);

  const toast = useCallback(({ title, description, variant, duration }) => {
    const text = [title, description].filter(Boolean).join(': ');
    const autoClose = duration ?? 4000;
    if (variant === 'destructive') {
      toastify.error(text, { autoClose });
    } else if (variant === 'success') {
      toastify.success(text, { autoClose });
    } else {
      toastify.info(text, { autoClose });
    }
  }, []);

  // Clear Form Logic
  const performClear = () => {
    setFormData({
      name: '',
      shortDescription: '',
      description: '',
      category: '',
      subcategoryId: '',
      basePrice: '',
      discountPercentage: '',
      displayPrice: '',
      discountPrice: '',
      isActive: true,
      isAvailable: true,
      availabilityMode: 'AUTO',
      preparationType: 'made_to_order',
      readyQuantity: '',
      preparationTimeMinutes: '20',
      availableFrom: '',
      availableTo: '',
      availabilityDays: DEFAULT_SCHEDULE,
      mainImage: null,
      existingMainImage: null,
      deliveryTimeEstimateMinutes: '30',
      pickupAvailable: false,
      pickupLocation: '',
      deliveryAreaLimits: '',
      tags: '',
      ingredients: '',
      estimatedServings: '1 person',
      spiceLevel: 'none',
      isFeatured: false,
      minOrderQty: 1,
      maxOrderQty: '',
      galleryImages: [],
      newGalleryFiles: [],
      sizeVariants: [],
      isComboOption: false,
      comboOptions: [],
      kitchenVendor: currentUser?.businessName || '',
      vendorLocation: currentUser?.businessAddress || '',
      vendorLat: currentUser?.businessLat || '',
      vendorLng: currentUser?.businessLng || '',
      deliveryCoverageZones: '',
      marketingEnabled: false,
      marketingCommissionType: 'flat',
      marketingCommission: '',
      marketingDuration: '',
      marketingStartDate: '',
      marketingEndDate: '',
      isEditOperation: false
    });
    setImagePreview('');
    setGalleryPreviews([]);
    // Clear draft from localStorage
    const draftKey = `fastfood_draft_${id || 'new'}`;
    localStorage.removeItem(draftKey);
    toast({ title: 'Form Cleared', description: 'You can start afresh.', variant: 'success' });
    setShowClearDialog(false);
  };



  const handleDialogClose = () => {
    setShowModal(false);
    if (onSuccess) {
      onSuccess(isEditMode);
    } else {
      // Navigate to the appropriate fast food management page based on context
      const basePath = location.pathname.includes('/seller/') ? '/seller/fast-food' : '/dashboard/fastfood';
      navigate(basePath);
    }
  };

  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(!!id);
  const [subcategoriesLoading, setSubcategoriesLoading] = useState(true);
  const [foodSubcategories, setFoodSubcategories] = useState([]);
  const { user: currentUser } = useAuth();
  const { categories: allCategories } = useCategories();
  const [sellers, setSellers] = useState([]);

  const normRole = String(currentUser?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const normRoles = Array.isArray(currentUser?.roles)
    ? currentUser.roles.map(r => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
    : [normRole];
  const isAdmin = normRole === 'admin' || normRole === 'superadmin' || normRoles.includes('admin') || normRoles.includes('superadmin');

  useEffect(() => {
    const fetchSellers = async () => {
      if (!isAdmin) return;
      try {
        const { data } = await adminApi.getAllUsers({ role: 'seller', limit: 100 });
        setSellers(data.users || []);
      } catch (err) {
        console.error('Failed to fetch sellers:', err);
      }
    };
    fetchSellers();
  }, [isAdmin]);

  // Derived seller context for hiding admin fields
  const isSellerContext = isSellerContextProp || (!isAdmin && (normRole === 'seller' || normRoles.includes('seller')));

  const [userLoading, setUserLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    shortDescription: '',
    description: '',
    category: '',
    subcategoryId: '',
    basePrice: '',
    discountPercentage: '',
    displayPrice: '', // NEW: Auto-calculated display price
    discountPrice: '', // NEW: Auto-calculated price after discount
    isActive: true,
    isAvailable: true, // Legacy field
    availabilityMode: 'AUTO', // NEW: Manual Status Override (AUTO, OPEN, CLOSED)
    preparationType: 'made_to_order',
    readyQuantity: '',
    preparationTimeMinutes: '20',
    availableFrom: '',
    availableTo: '',
    availabilityDays: DEFAULT_SCHEDULE, // NEW: Day-specific schedule
    mainImage: null,
    // For edit mode - track existing image
    existingMainImage: null,
    // Delivery Rules
    deliveryTimeEstimateMinutes: '30',
    pickupAvailable: false,
    pickupLocation: '',
    deliveryAreaLimits: '',
    // Additional Fields
    tags: '',
    ingredients: '',
    // NEW FIELDS
    estimatedServings: '1 person',
    isFeatured: false,
    minOrderQty: 1,
    maxOrderQty: '',
    spiceLevel: 'none',
    dailyLimit: '',
    customizations: [],
    // Gallery Images
    galleryImages: [], // Will hold existing image filenames (strings)
    newGalleryFiles: [], // Will hold new File objects
    // Size Variants
    sizeVariants: [],
    isComboOption: false,
    comboOptions: [],
    kitchenVendor: '',
    vendor: '',
    vendorLocation: '',
    // Delivery Configuration
    deliveryCoverageZones: '',
    // Marketing Configuration
    marketingEnabled: false,
    marketingCommissionType: 'flat',
    marketingCommission: '',
    marketingDuration: '',
    marketingStartDate: '',
    marketingEndDate: '',
    // Flag for edit operations
    isEditOperation: false
  });
  const [imagePreview, setImagePreview] = useState('');
  // Enhanced gallery preview state
  const [galleryPreviews, setGalleryPreviews] = useState([]); // { url, isFile, original }
  const [vendorInfo, setVendorInfo] = useState(null);

  const selectedSellerProfile = isAdmin && formData.vendor
    ? sellers.find((s) => String(s.id) === String(formData.vendor))
    : null;
  // Auto-save integration
  const draftKey = `fastfood_draft_${id || 'new'}`;

  // CRITICAL FIX: Use ref to hold formData to prevent dependency loop
  const formDataRef = useRef(formData);

  // Keep ref in sync with formData
  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  const restoreDraft = useCallback((draftData) => {
    if (!draftData) return;

    // Never let an older localStorage draft clobber fresher server data in edit mode
    if (isEditMode && initialProduct?.updatedAt) {
      const itemUpdatedMs = new Date(initialProduct.updatedAt).getTime();
      const draftSavedMs = draftData._lastSaved ? new Date(draftData._lastSaved).getTime() : 0;
      if (!Number.isNaN(itemUpdatedMs) && draftSavedMs < itemUpdatedMs) {
        console.log('⏭️ Skipping stale draft older than server record');
        return;
      }
    }

    console.log('🍔 Restoring draft data:', draftData);

    // Merge draft data with initial structure to ensure new fields act correctly
    // We intentionally exclude image objects (File) as they can't be restored from JSON
    setFormData(prev => ({
      ...prev,
      ...draftData,
      mainImage: null, // Files cannot be restored
      newGalleryFiles: [], // Files cannot be restored
      // Restore arrays properly
      availabilityDays: Array.isArray(draftData.availabilityDays) ? draftData.availabilityDays : prev.availabilityDays
    }));

    toast({
      title: "Draft Restored",
      description: "Your previous progress has been restored.",
    });
  }, [toast, isEditMode, initialProduct?.updatedAt]);

  const { clearDraft, lastSaved } = useAutoSave(
    // Only auto-save if in create mode or edit mode with valid ID, and NOT in view mode
    (!isViewMode) ? draftKey : null,
    formData,
    restoreDraft,
    { debounceMs: 1000 }
  );

  // Server-side Autosave Effect (Only in Edit Mode, and only after hydration + actual user edits)
  // CRITICAL FIX: Use formDataRef.current inside effect, only depend on lastSaved
  useEffect(() => {
    if (!lastSaved || !isEditMode || !id || isViewMode) return;
    if (!hydratedEditKeyRef.current || !Object.keys(originalData).length) return;
    if (detectChanges().length === 0) return;

    // Check if we have minimum required fields using the ref
    const currentFormData = formDataRef.current;
    if (!currentFormData.name || !currentFormData.basePrice) return;

    const performServerAutosave = async () => {
      console.log('🔄 Performing background server autosave...');
      try {
        const submitData = new FormData();

        // Append all form data using the ref
        Object.keys(currentFormData).forEach(key => {
          if (key === 'galleryImages' || key === 'newGalleryFiles' || key === 'mainImage' || key === '_lastSaved') return;
          if (key === 'marketingDuration') {
            const dur = parseInt(currentFormData[key], 10);
            submitData.append(key, String(dur >= 1 ? dur : 30));
            return;
          }
          if (key === 'readyQuantity') {
            if (currentFormData.preparationType === 'made_to_order') {
              submitData.append(key, '');
            } else if (currentFormData[key] === null || currentFormData[key] === undefined || currentFormData[key] === '') {
              submitData.append(key, currentFormData.preparationType === 'both' ? '5' : '');
            } else {
              submitData.append(key, String(currentFormData[key]));
            }
            return;
          }
          if (['preparationTimeMinutes'].includes(key) && (!currentFormData[key] || Number(currentFormData[key]) <= 0)) {
            submitData.append(key, currentFormData.preparationType === 'ready' ? '5' : '20');
            return;
          }
          // Handle complex objects
          if (typeof currentFormData[key] === 'object' && currentFormData[key] !== null) {
            if (Array.isArray(currentFormData[key])) {
              submitData.append(key, JSON.stringify(currentFormData[key]));
            } else {
              submitData.append(key, JSON.stringify(currentFormData[key]));
            }
          } else {
            submitData.append(key, currentFormData[key]);
          }
        });

        // FIX: Removed the line that forced draft='true' for autosave
        // The backend controller will handle status logic correctly based on user role
        // Regular sellers will get reviewStatus='pending', admins get reviewStatus='approved'

        // Call update API (silent)
        if (apiType === 'product') {
          await productApi.update(id, submitData);
        } else {
          await fastFoodService.updateFastFood(id, submitData);
        }
        console.log('✅ Background autosave complete.');

        // Optional: show small indicator
        // toast({ title: "Saved", description: "Changes saved.", duration: 1000 });
      } catch (error) {
        console.warn('Background autosave failed:', error);
      }
    };

    performServerAutosave();
  }, [lastSaved, isEditMode, id, isViewMode]);


  // Track mode transitions to prevent auto-submission
  const modeTransitionRef = useRef(false);
  const previousModeRef = useRef(mode);
  const draftSubmissionRef = useRef(false);


  // Changes dialog state
  const [showChangesDialog, setShowChangesDialog] = useState(false);
  const [changes, setChanges] = useState([]);
  const [originalData, setOriginalData] = useState({});

  // Function to detect changes between original and current data
  const detectChanges = () => {
    if (!isEditMode || !Object.keys(originalData).length) return [];

    const detectedChanges = [];

    // Compare each field
    Object.keys(formData).forEach(key => {
      const originalValue = originalData[key];
      const currentValue = formData[key];

      // Skip strictly internal or derived fields
      if (['existingMainImage', 'hasNewMainImage', 'isEditOperation', 'discountPrice'].includes(key)) {
        return;
      }

      // Special handling for Main Image change detection
      if (key === 'mainImage') {
        if (currentValue instanceof File) {
          detectedChanges.push({
            field: 'Main Image',
            type: 'modified',
            before: originalData.existingMainImage || '(no image)',
            after: currentValue.name + ' (new upload)'
          });
        }
        return;
      }

      // Special handling for Gallery Images (New Uploads)
      if (key === 'newGalleryFiles') {
        if (currentValue && currentValue.length > 0) {
          detectedChanges.push({
            field: 'Gallery (New Uploads)',
            type: 'modified',
            before: '(none)',
            after: `${currentValue.length} new image(s) added`
          });
        }
        return;
      }

      // Handle nested objects
      if (typeof currentValue === 'object' && currentValue !== null && !Array.isArray(currentValue)) {
        if (JSON.stringify(originalValue) !== JSON.stringify(currentValue)) {
          detectedChanges.push({
            field: key,
            type: 'modified',
            before: originalValue || {},
            after: currentValue
          });
        }
        return;
      }

      // Handle arrays
      if (Array.isArray(currentValue)) {
        if (JSON.stringify(originalValue || []) !== JSON.stringify(currentValue)) {
          detectedChanges.push({
            field: key,
            type: 'modified',
            before: originalValue || [],
            after: currentValue
          });
        }
        return;
      }

      // Handle primitive values (Booleans, Strings, Numbers)
      const normOriginal = (originalValue === null || originalValue === undefined) ? '' : originalValue;
      const normCurrent = (currentValue === null || currentValue === undefined) ? '' : currentValue;

      if (String(normOriginal) !== String(normCurrent)) {
        detectedChanges.push({
          field: key,
          type: 'modified',
          before: normOriginal,
          after: normCurrent
        });
      }
    });

    return detectedChanges;
  };

  // Simple authentication check
  const fetchUserData = useCallback(async () => {
    try {
      const response = await api.get('/auth/me');
      if (response.data) {
        localStorage.setItem('user', JSON.stringify(response.data));
        return response.data;
      }
      return null;
    } catch (error) {
      console.error('Error fetching user data:', error);
      return null;
    }
  }, []);

  const checkAuth = useCallback(async () => {
    const token = localStorage.getItem('token');
    let user;

    try {
      const userString = localStorage.getItem('user');
      user = userString ? JSON.parse(userString) : null;

      // If we have a token but no user, try to fetch the user data
      if (token && !user) {
        console.log('Token exists but no user data, fetching user...');
        user = await fetchUserData();
      }
    } catch (error) {
      console.error('Error parsing user data:', error);
      user = null;
    }

    console.log('User object:', user);
    console.log('Token exists:', !!token);

    if (!token || !user) {
      console.log('No token or user, redirecting to login');
      navigate('/login');
      return null;
    }

    const allowedRoles = ['admin', 'superadmin', 'super_admin', 'super admin', 'seller'];
    const userRole = String(user?.role || '').toLowerCase();
    const userRoles = Array.isArray(user?.roles) ? user.roles.map(r => String(r).toLowerCase()) : [userRole];

    console.log('Checking if role is allowed. Role:', userRole, 'Roles:', userRoles, 'Allowed roles:', allowedRoles);

    const isAllowed = allowedRoles.some(role => userRoles.includes(role) || userRole === role);

    if (!isAllowed) {
      console.log('Role not allowed, redirecting to dashboard');
      navigate('/dashboard');
      return null;
    }

    return user;
  }, [navigate, fetchUserData]);

  useEffect(() => {
    const verifyAuth = async () => {
      const user = await checkAuth();
      if (user) {
        // user is already available via useAuth hook as currentUser
        setAuthLoading(false);
      }
    };

    console.log('🔐 FastFoodForm verifyAuth effect triggered');
    verifyAuth();
  }, [checkAuth]);



  // Auto-calculate Marketing Duration based on Start/End Dates
  useEffect(() => {
    if (formData.marketingStartDate && formData.marketingEndDate) {
      const start = new Date(formData.marketingStartDate);
      const end = new Date(formData.marketingEndDate);
      // Calculate difference in milliseconds
      const diffTime = end - start;
      // Convert to days (ceil to ensure at least 1 day if any time diff, but Math.round is safer for dates)
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays >= 0) {
        setFormData(prev => ({ ...prev, marketingDuration: diffDays === 0 ? 1 : diffDays }));
      }
    }
  }, [formData.marketingStartDate, formData.marketingEndDate]);

  // Function to load food & drinks subcategories — tries context first, then direct API
  const loadFoodSubcategories = useCallback(async () => {
    console.log('📂 loadFoodSubcategories called, allCategories length:', allCategories?.length ?? 0);
    setSubcategoriesLoading(true);

    try {
      // STEP 1: Try to get subcategories from context allCategories
      if (allCategories && allCategories.length > 0) {
        // Find categories explicitly tagged as 'fast_food'
        const foodCategories = allCategories.filter(cat =>
          String(cat.taxonomyType) === 'fast_food'
        );

        console.log('Found food categories by taxonomyType:', foodCategories.length);

        if (foodCategories.length > 0) {
          // For FastFoodForm, we focus on the first matching category or merge all subcategories
          // Usually there is only one "Fast Food" or "Food & Drinks" category
          const mainFoodCategory = foodCategories[0];
          const foodSubcatList = mainFoodCategory.Subcategory || mainFoodCategory.subcategories || [];
          console.log('Food subcategories from taxonomy:', foodSubcatList.length, foodSubcatList);

          if (foodSubcatList.length > 0) {
            setFoodSubcategories(foodSubcatList);
            setSubcategoriesLoading(false);
            return;
          }

          // Context has the category but no subcategories — fetch them directly
          console.log('⚠️ Context has Food category but no subcategories. Fetching via API...');
          try {
            const { default: api } = await import('@/shared/services/api');
            const res = await api.get(`/categories/${mainFoodCategory.id}/subcategories`);
            const subs = Array.isArray(res.data) ? res.data : [];
            console.log('✅ Fetched subcategories via API:', subs.length);
            if (subs.length > 0) {
              setFoodSubcategories(subs);
              setSubcategoriesLoading(false);
              return;
            }
          } catch (apiErr) {
            console.error('Direct subcategory API fetch failed:', apiErr.message);
          }
        }
      }

      // STEP 2: Full fallback — fetch all categories from API directly
      console.log('⚠️ Context missing food categories. Fetching all categories via API...');
      try {
        const { default: api } = await import('@/shared/services/api');
        const res = await api.get('/categories');
        const cats = Array.isArray(res.data) ? res.data : [];
        const foodCat = cats.find(c =>
          c.name.toLowerCase() === 'food & drinks' ||
          c.name.toLowerCase() === 'food and drinks' ||
          (c.name.toLowerCase().includes('food') && c.name.toLowerCase().includes('drink'))
        );
        if (foodCat) {
          const subs = foodCat.Subcategory || foodCat.subcategories || [];
          if (subs.length > 0) {
            console.log('✅ Fallback: set food subcategories:', subs.length);
            setFoodSubcategories(subs);
            setSubcategoriesLoading(false);
            return;
          }
        }
      } catch (fallbackErr) {
        console.error('Full category fallback API fetch failed:', fallbackErr.message);
      }

      console.warn('No Food & Drinks subcategories found anywhere — showing empty list');
      setFoodSubcategories([]);
    } catch (error) {
      console.error('Failed to process food subcategories:', error);
      setFoodSubcategories([]);
    } finally {
      setSubcategoriesLoading(false);
    }
  }, [allCategories]);

  useEffect(() => {
    // Always try to load — even if allCategories is empty (will use direct API fallback)
    loadFoodSubcategories();
  }, [allCategories, loadFoodSubcategories]);

  // For ready-to-order items, system route fee is used; for made-to-order, admin sets unique fee per item
  useEffect(() => {
    // Each prepared-on-order fastfood has its unique custom delivery fee
  }, []);


  const hasResetNewForm = useRef(false);
  const hydratedEditKeyRef = useRef(null);
  useEffect(() => {
    console.log('🔄 useEffect [id, isEditMode, isViewMode, foodSubcategories] TRIGGERED:', {
      id, isEditMode, isViewMode,
      subcategoriesCount: foodSubcategories.length,
      hasInitialProduct: !!initialProduct
    });
    if (isEditMode || isViewMode) {
      const hydrationKey = `${id || 'none'}:${mode}:${initialProduct?.id || 'none'}`;
      if (hydratedEditKeyRef.current === hydrationKey) {
        return;
      }
      const fetchItem = async () => {
        try {
          // If initialProduct is provided, we still check for vendorDetail
          // If vendorDetail is missing, we fetch it from the backend to ensure view mode is complete
          let item = initialProduct;

          if (id && (!item || (isViewMode && !item.vendorDetail))) {
            const response = await fastFoodService.getFastFoodById(id);
            if (response.success) {
              item = response.data;
            } else if (!item) {
              // Only navigate away if we have no item at all
              toast({ title: 'Error', description: 'Failed to load fast food item.', variant: 'destructive' });
              if (onCancel) onCancel();
              else navigate('/dashboard/fastfood');
              return;
            }
          }

          if (item && item.vendorDetail) {
            setVendorInfo(item.vendorDetail);
          }

          // Safe availability days parsing
          let availabilityDays = ensureArray(item.availabilityDays);
          if (availabilityDays.length === 0) {
            availabilityDays = DEFAULT_SCHEDULE;
          }

          // Check if the existing category is in our food subcategories
          // We do this check only if subcategories are loaded, otherwise keep original
          // If subcategories load LATER, we might want another effect to sync, but usually keeping the string is safe.
          let validCategory = item.category || '';
          let validSubcategoryId = item.subcategoryId || '';

          if (foodSubcategories.length > 0) {
            const matchingSubcat = foodSubcategories.find(s => s.name === item.category);
            validCategory = matchingSubcat ? item.category : (item.category || '');
            validSubcategoryId = matchingSubcat ? matchingSubcat.id : (item.subcategoryId || '');
          }

          const formDataObject = {
            name: item.name || '',
            shortDescription: item.shortDescription || '',
            description: item.description || '',
            vendor: item.vendor || item.vendorId || '',
            vendorLat: item.vendorLat || '',
            vendorLng: item.vendorLng || '',
            category: validCategory,
            subcategoryId: validSubcategoryId,
            basePrice: item.basePrice || '',
            discountPercentage: item.discountPercentage || '',
            discountPrice: item.discountPrice || '',
            isActive: item.isActive,
            preparationType: (() => {
              const raw = String(item.preparationType || '').toLowerCase().trim();
              if (raw === 'both' || raw === 'flexible') return 'both';
              if (raw === 'ready' || raw === 'ready_to_order' || raw === 'ready_food') return 'ready';
              if (Number(item.readyQuantity || 0) > 0) return 'both';
              return 'made_to_order';
            })(),
            readyQuantity: item.readyQuantity !== null && item.readyQuantity !== undefined ? item.readyQuantity : '',
            preparationTimeMinutes: item.preparationTimeMinutes || '',
            availableFrom: item.availableFrom || '',
            availableTo: item.availableTo || '',
            mainImage: null, // We don't pre-fill file inputs, but track if it's a new upload
            existingMainImage: item.mainImage || null, // Store existing image URL
            // Delivery Rules
            deliveryTimeEstimateMinutes: item.deliveryTimeEstimateMinutes || '',
            pickupAvailable: item.pickupAvailable !== undefined ? item.pickupAvailable : false,
            pickupLocation: item.pickupLocation || '',
            deliveryAreaLimits: ensureArray(item.deliveryAreaLimits).join(', '),
            // Additional Fields
            tags: ensureArray(item.tags).join(', '),
            ingredients: (() => {
              let ings = recursiveParse(item.ingredients);

              if (Array.isArray(ings)) {
                return ings.map(ing => {
                  const parsedIng = recursiveParse(ing);
                  if (typeof parsedIng === 'string') return parsedIng;

                  if (parsedIng && typeof parsedIng === 'object') {
                    // Robust check for nested ingredients in 'name' field (data corruption recovery)
                    const unwrappedName = recursiveParse(parsedIng.name);

                    if (Array.isArray(unwrappedName)) {
                      return unwrappedName.map(subItem => {
                        const sub = recursiveParse(subItem);
                        const n = sub.name || (typeof sub === 'string' ? sub : '');
                        const q = sub.quantity || '';
                        const u = sub.unit || '';
                        return `${n} ${q || u ? `(${q} ${u})` : ''}`.trim();
                      }).join('\n');
                    }

                    const name = typeof unwrappedName === 'string' ? unwrappedName : (parsedIng.name || '');
                    const qty = parsedIng.quantity || '';
                    const unit = parsedIng.unit || '';
                    return `${name} ${qty || unit ? `(${qty} ${unit})` : ''}`.trim() || '';
                  }
                  return '';
                }).filter(Boolean).join('\n');
              }

              // If it's a string but not an array (e.g. newline separated)
              if (typeof ings === 'string') return ings;

              return '';
            })(),
            spiceLevel: item.spiceLevel || 'medium',
            // Gallery Images
            galleryImages: ensureArray(item.galleryImages),
            // Size Variants and Combo Options
            sizeVariants: ensureArray(item.sizeVariants),
            isComboOption: item.isComboOption || false,
            comboOptions: ensureArray(item.comboOptions),
            // Production Limits
            dailyLimit: item.dailyLimit || '',
            kitchenVendor: item.kitchenVendor || '',
            vendorLocation: item.vendorLocation || '',
            displayPrice: item.displayPrice || '',
            estimatedServings: item.estimatedServings || '1 person',
            isFeatured: item.isFeatured || false,
            minOrderQty: item.minOrderQty !== undefined && item.minOrderQty !== null ? item.minOrderQty : 1,
            maxOrderQty: item.maxOrderQty || '',
            // Delivery Configuration
            deliveryCoverageZones: ensureArray(item.deliveryCoverageZones).join(', '),
            // Marketing Configuration
            marketingCommissionType: item.marketingCommissionType || 'flat',
            marketingCommission: item.marketingCommissionType === 'percentage' ? (item.marketingCommissionPercentage || 0) : (item.marketingCommission || 0),
            marketingEnabled: item.marketingEnabled || false,
            marketingStartDate: item.marketingStartDate || '',
            marketingEndDate: item.marketingEndDate || '',
            marketingDuration: item.marketingDuration && Number(item.marketingDuration) >= 1 ? item.marketingDuration : 30,
            // Calculate duration if dates are present
            ...(() => {
              if (item.marketingStartDate && item.marketingEndDate) {
                const start = new Date(item.marketingStartDate);
                const end = new Date(item.marketingEndDate);
                const diffTime = end.getTime() - start.getTime();
                const diffDays = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
                return { marketingDuration: diffDays };
              }
              return {};
            })(),
            // Weekly availability schedule
            availabilityDays: availabilityDays,
            isAvailable: item.isAvailable !== undefined ? item.isAvailable : true,
            availabilityMode: item.availabilityMode || 'AUTO',
            customizations: ensureArray(item.customizations),
            // Flag to track if this is an edit operation
            isEditOperation: true
          };

          hydratedEditKeyRef.current = hydrationKey;
          setFormData(formDataObject);
          setOriginalData({ ...formDataObject }); // Store original data for change tracking
          // Auto-expand optional accordions only when editing/viewing items that actually use them
          if (formDataObject.sizeVariants.length > 0 || formDataObject.isComboOption || formDataObject.comboOptions.length > 0 || formDataObject.maxOrderQty) {
            setShowVariantsSection(true);
          }
          if (formDataObject.ingredients) {
            setShowNutritionSection(true);
          }
          if (isViewMode || formDataObject.tags || formDataObject.marketingEnabled) {
            setShowAdvancedDeliverySection(true);
          }
          if (item.mainImage) {
            setImagePreview(resolveImageUrl(item.mainImage));
          }


          // Initial gallery previews - use the safe array from formDataObject
          const galleryImagesArray = formDataObject.galleryImages;

          if (galleryImagesArray.length > 0) {
            setGalleryPreviews(galleryImagesArray.map(img => ({
              url: resolveImageUrl(img),
              isFile: false,
              original: img
            })));
          } else {
            setGalleryPreviews([]);
          }
        } catch (error) {
          console.error('❌ FastFoodForm fetchItem error:', error);
          if (!initialProduct) {
            toast({ title: 'Error', description: 'Failed to fetch item details.', variant: 'destructive' });
            if (onCancel) onCancel();
            else navigate('/dashboard/fastfood');
          } else {
            console.log('⚠️ Error occurred but using initialProduct as fallback');
          }
        } finally {
          setPageLoading(false);
        }
      };
      fetchItem();
    } else if (!hasResetNewForm.current) {
      // Robustly ensure category is empty for new forms on first mount
      // This overrides any stale drafts matching old default patterns
      console.log('✨ Fresh Form Detect: Initializing empty category defaults');
      setFormData(prev => ({
        ...prev,
        category: '',
        subcategoryId: '',
        preparationTimeMinutes: prev.preparationTimeMinutes || '20',
        deliveryTimeEstimateMinutes: prev.deliveryTimeEstimateMinutes || '30',
        pickupAvailable: false,
        estimatedServings: prev.estimatedServings || '1 person',
        availableFrom: '',
        availableTo: '',
        minOrderQty: 1,
        // Pre-populate business name and location from user profile
        kitchenVendor: prev.kitchenVendor || currentUser?.businessName || '',
        vendorLocation: prev.vendorLocation || currentUser?.businessAddress || '',
        vendorLat: prev.vendorLat || currentUser?.businessLat || '',
        vendorLng: prev.vendorLng || currentUser?.businessLng || ''
      }));
      hasResetNewForm.current = true;
    }
  }, [id, isEditMode, isViewMode, initialProduct, navigate, toast, foodSubcategories, currentUser]);

  // Pre-populate business info when an Admin selects a seller from the dropdown
  useEffect(() => {
    if (isAdmin && formData.vendor && sellers.length > 0) {
      const selectedSeller = sellers.find(s => String(s.id) === String(formData.vendor));
      if (selectedSeller) {
        setFormData(prev => ({
          ...prev,
          kitchenVendor: selectedSeller.businessName || prev.kitchenVendor,
          vendorLocation: selectedSeller.businessAddress || prev.vendorLocation,
          vendorLat: selectedSeller.businessLat || prev.vendorLat,
          vendorLng: selectedSeller.businessLng || prev.vendorLng,
        }));
      }
    }
  }, [formData.vendor, isAdmin, sellers]);

  // Marketing Duration calculation
  useEffect(() => {
    if (formData.marketingStartDate && formData.marketingEndDate) {
      const start = new Date(formData.marketingStartDate);
      const end = new Date(formData.marketingEndDate);
      const diffTime = end.getTime() - start.getTime();
      const diffDays = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
      if (formData.marketingDuration !== diffDays) {
        setFormData(prev => ({ ...prev, marketingDuration: diffDays }));
      }
    }
  }, [formData.marketingStartDate, formData.marketingEndDate, formData.marketingDuration]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData(prev => {
      const newData = {
        ...prev,
        [name]: type === 'checkbox' ? checked : value,
      };

      // Auto-calculate discountPrice based on context
      if (['basePrice', 'displayPrice', 'discountPercentage'].includes(name)) {
        const nextBase = parseFloat(name === 'basePrice' ? value : prev.basePrice) || 0;
        const nextDisplay = parseFloat(name === 'displayPrice' ? value : prev.displayPrice) || 0;
        const nextPct = parseFloat(name === 'discountPercentage' ? value : prev.discountPercentage) || 0;

        // Determine anchor price for calculation
        // Seller: Usually doesn't specify display/discount prices (admin does during listing)
        // Admin: Display Price is the anchor
        if (isSellerContext) {
          // For sellers, we don't automatically calculate a discountPrice based on basePrice
          // unless we want to allow them to suggest a discounted price.
          // But based on user feedback, displayPrice (and thus derived prices) shouldn't have values.
          newData.discountPrice = '';
          newData.displayPrice = '';
        } else {
          const anchorPrice = nextDisplay;
          newData.discountPrice = anchorPrice > 0 ? (anchorPrice * (1 - nextPct / 100)).toFixed(2) : '';
        }
      }

      return newData;
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFormData(prev => ({
        ...prev,
        mainImage: file,
        // Mark that we have a new image in edit mode
        ...(isEditMode && { hasNewMainImage: true })
      }));
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // Enhanced authentication validation function
  const validateAuth = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      console.log('🚨 No authentication token found');
      return false;
    }

    try {
      // Test the token by making a simple API call
      await api.get('/auth/me');
      console.log('✅ Authentication token is valid');
      return true;
    } catch (error) {
      console.log('🚨 Token validation failed:', error.message);
      // Clear invalid token
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      return false;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    console.log('🚀 Form Submit Debug:', {
      isViewMode,
      isEditMode,
      mode,
      hasId: !!id,
      pathname: location.pathname,
      eventType: e?.type,
      eventTarget: e?.target?.tagName,
      submitter: e?.submitter?.outerHTML?.substring(0, 100),
      stackTrace: new Error().stack
    });

    // CRITICAL: Prevent submission during mode transitions
    if (modeTransitionRef.current) {
      console.log('⛔ Form submission blocked: mode transition in progress');
      return;
    }

    // CRITICAL: Prevent submission in view mode
    if (isViewMode) {
      console.log('⛔ Form submission blocked: currently in view mode');
      return;
    }

    // For listing/approval, bypass change detection
    if (listMode) {
      console.log('🚀 List Mode active - Bypassing change detection and saving directly');
      await performSave();
      return;
    }

    // For edit mode, detect changes and show dialog
    if (isEditMode) {
      const detectedChanges = detectChanges();
      if (detectedChanges.length > 0) {
        console.log('📋 Changes detected:', detectedChanges);
        setChanges(detectedChanges);
        setShowChangesDialog(true);
        return; // Stop here, actual save happens in performSave
      } else {
        toast({
          title: 'No Changes',
          description: 'No changes detected to save.',
          variant: 'default',
        });
        return;
      }
    }

    // For create mode, save directly
    await performSave();
  };

  // Actual save function (called after dialog confirmation or directly for create mode)
  const performSave = async () => {
    // [NEW] Validation for Admin "Approve & List" Workflow
    if (listMode) {
      console.log('🛡️ Validating listing requirements...');

      const showListingError = (title, description, scrollToId) => {
        setValidationError({ title, description, scrollToId });
        setLoading(false);
      };

      // 1. Display Price Validation
      if (!formData.displayPrice || parseFloat(formData.displayPrice) <= 0) {
        showListingError(
          'Display Price Required',
          'Display Price determines the selling price and is required before this item can be listed. Please enter a valid display price.',
          'displayPrice'
        );
        return;
      }

      // 3. Marketing Configuration Validation (Only if enabled)
      if (formData.marketingEnabled) {
        if (!formData.marketingCommission || parseFloat(formData.marketingCommission) <= 0) {
          showListingError(
            'Marketing Commission Required',
            'Marketing is enabled but no commission value has been set. Please enter a valid marketing commission or disable marketing.',
            null
          );
          return;
        }
        if (!formData.marketingStartDate || !formData.marketingEndDate) {
          showListingError(
            'Campaign Dates Required',
            'Marketing is enabled but the campaign start and/or end dates are missing. Please set both dates or disable marketing.',
            null
          );
          return;
        }
      }
    }
    setLoading(true);

    // DEBUG: Log authentication state
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    console.log('🚀 performSave Debug:', {
      hasToken: !!token,
      tokenLength: token?.length,
      hasUser: !!user,
      userData: user ? JSON.parse(user) : null,
      currentUser: currentUser,
      isEditMode,
      isViewMode
    });

    // Validate authentication first
    const isAuthValid = await validateAuth();
    if (!isAuthValid) {
      toast({
        title: 'Authentication Required',
        description: 'Please log in to update FastFood items.',
        variant: 'destructive',
      });
      setLoading(false);
      if (onCancel) onCancel();
      else navigate('/login'); // If auth fails during save, login is better than products
      return;
    }

    const scrollToError = (id) => {
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.focus({ preventScroll: true }); // Prevent double scroll, just focus
        // Add a temporary highlight effect
        element.classList.add('ring-2', 'ring-red-500', 'ring-offset-2');
        setTimeout(() => {
          element.classList.remove('ring-2', 'ring-red-500', 'ring-offset-2');
        }, 2000);
      } else {
        console.warn(`⚠️ Could not find element with id '${id}' to scroll to.`);
      }
    };

    // Validate required fields
    console.log('📝 Validating Name:', formData.name);
    if (!formData.name.trim()) {
      console.error('❌ Validation Failed: Name is required');
      toast({
        title: 'Validation Error',
        description: 'Item name is required.',
        variant: 'destructive',
      });
      setLoading(false);
      scrollToError('name');
      return;
    }

    const effectiveShortDescription =
      formData.shortDescription?.trim() ||
      (formData.description?.trim() ? formData.description.trim().slice(0, 140) : formData.name.trim());

    console.log('📝 Validating Category:', formData.category);
    if (!formData.category) {
      console.error('❌ Validation Failed: Category is required');
      toast({
        title: 'Validation Error',
        description: 'Category is required.',
        variant: 'destructive',
      });
      setLoading(false);
      scrollToError('category');
      return;
    }

    console.log('📝 Validating Base Price:', formData.basePrice);
    if (!formData.basePrice || parseFloat(formData.basePrice) <= 0) {
      console.error('❌ Validation Failed: Base Price is invalid', formData.basePrice);
      toast({
        title: 'Validation Error',
        description: 'Valid base price is required.',
        variant: 'destructive',
      });
      setLoading(false);
      scrollToError('basePrice');
      return;
    }

    // NEW: Validate displayPrice >= basePrice (Only if listing or if displayPrice is set)
    const basePrice = parseFloat(formData.basePrice);
    const displayPrice = parseFloat(formData.displayPrice || 0);

    // Only validate if we are in listMode (must be valid) OR if (NOT seller and displayPrice > 0)
    // Sellers may have a displayPrice > 0 from a previous approval, but they can't see/edit it, so we shouldn't block them.
    if ((listMode || (!isSellerContext && displayPrice > 0)) && displayPrice < basePrice) {
      console.error('❌ Validation Failed: Display Price < Base Price');
      toast({
        title: 'Validation Error',
        description: 'Display price must be greater than or equal to base price.',
        variant: 'destructive',
      });
      setLoading(false);
      scrollToError('displayPrice');
      return;
    }

    // NEW: Validate discountPrice > 0
    const discountPrice = parseFloat(formData.discountPrice || 0);
    if ((listMode || (!isSellerContext && discountPrice > 0)) && discountPrice <= 0) {
      console.error('❌ Validation Failed: Discount Price invalid');
      toast({
        title: 'Validation Error',
        description: 'Discount price must be greater than 0. Check display price and discount percentage.',
        variant: 'destructive',
      });
      setLoading(false);
      scrollToError('displayPrice'); // Scroll to displayPrice as discountPrice is read-only
      return;
    }

    console.log('📝 Validating Prep Time:', formData.preparationTimeMinutes);
    if (formData.preparationType !== 'ready' && (!formData.preparationTimeMinutes || parseInt(formData.preparationTimeMinutes) <= 0)) {
      console.error('❌ Validation Failed: Prep Time invalid');
      toast({
        title: 'Validation Error',
        description: 'Valid preparation time is required for prepared on order items.',
        variant: 'destructive',
      });
      setLoading(false);
      scrollToError('preparationTimeMinutes');
      return;
    }

    // Main image is required for new items; Gallery images are optional
    if (!isEditMode && !formData.mainImage) {
      toast({
        title: 'Validation Error',
        description: 'Main image is required for new items.',
        variant: 'destructive',
        duration: 5000
      });
      setLoading(false);
      scrollToError('mainImage');
      return;
    }

    if (galleryPreviews.length > 3) {
      toast({
        title: 'Validation Error',
        description: 'Maximum 3 gallery images allowed.',
        variant: 'destructive',
      });
      setLoading(false);
      return;
    }

    console.log('✅ ALL VALIDATION PASSED');

    try {
      // CRITICAL FIX: Declare response variable
      let response;

      // Build FormData payload to match backend expectations (multipart/form-data)
      // Check if we have files to upload
      const hasNewFiles = (formData.mainImage instanceof File) || (formData.newGalleryFiles && formData.newGalleryFiles.length > 0);

      let submitData;

      if (!hasNewFiles && isEditMode) {
        // use JSON for updates without files (more reliable)
        console.log('🚀 No new files, using JSON payload for update');
        submitData = {
          name: formData.name,
          shortDescription: effectiveShortDescription,
          description: formData.description || effectiveShortDescription,
          category: formData.category,
          subcategoryId: formData.subcategoryId || null,
          basePrice: formData.basePrice,
          discountPercentage: formData.discountPercentage || 0,
          discountPrice: formData.discountPrice || null,
          preparationType: formData.preparationType || 'made_to_order',
          readyQuantity: formData.readyQuantity !== '' && formData.readyQuantity !== null && formData.readyQuantity !== undefined ? parseInt(formData.readyQuantity, 10) : null,
          preparationTimeMinutes: formData.preparationType === 'ready' ? (Number(formData.preparationTimeMinutes) || 5) : formData.preparationTimeMinutes,

          // Arrays - sent as actual arrays in JSON
          tags: (formData.tags || '').split(',').map(x => x.trim()).filter(Boolean),
          ingredients: (formData.ingredients || '').split('\n').map(x => x.trim()).filter(Boolean),

          ...(formData.displayPrice && parseFloat(formData.displayPrice) > 0 ? { displayPrice: formData.displayPrice } : {}),
          estimatedServings: formData.estimatedServings || '1 person',
          spiceLevel: formData.spiceLevel || 'none',
          isFeatured: formData.isFeatured,
          minOrderQty: formData.minOrderQty || 1,
          ...(formData.maxOrderQty ? { maxOrderQty: formData.maxOrderQty } : {}),
          ...(formData.kitchenVendor?.trim() ? { kitchenVendor: formData.kitchenVendor.trim() } : {}),
          ...(formData.vendorLocation?.trim() ? { vendorLocation: formData.vendorLocation.trim() } : {}),
          ...(formData.vendorLat ? { vendorLat: formData.vendorLat } : {}),
          ...(formData.vendorLng ? { vendorLng: formData.vendorLng } : {}),
          [apiType === 'product' ? 'sellerId' : 'vendor']: forcedVendorId || formData.vendor || initialProduct?.vendor || currentUser?.id,
          vendor: forcedVendorId || formData.vendor || initialProduct?.vendor || currentUser?.id,
          isAvailable: true,
          isActive: listMode ? true : formData.isActive,

          galleryImages: formData.galleryImages || [],

          sizeVariants: formData.sizeVariants || [],
          isComboOption: formData.isComboOption,
          comboOptions: formData.comboOptions || [],

          // Marketing Configuration
          marketingEnabled: formData.marketingEnabled || false,
          marketingCommissionType: formData.marketingCommissionType || 'flat',
          marketingCommission: parseFloat(formData.marketingCommission) || 0,
          marketingDuration: parseInt(formData.marketingDuration) || 30,
          marketingStartDate: formData.marketingStartDate || null,
          marketingEndDate: formData.marketingEndDate || null
        };
      } else {
        // Use FormData for file uploads or Create mode
        console.log('🚀 Files detected or Create mode, using FormData payload');
        submitData = new FormData();

        // Basic fields
        submitData.append('name', formData.name);
        submitData.append('shortDescription', effectiveShortDescription);
        submitData.append('description', formData.description || effectiveShortDescription);
        submitData.append('category', formData.category);
        submitData.append('subcategoryId', String(formData.subcategoryId || ''));
        submitData.append('basePrice', formData.basePrice);
        submitData.append('discountPercentage', formData.discountPercentage || 0);
        if (formData.discountPrice && parseFloat(formData.discountPrice) > 0) submitData.append('discountPrice', formData.discountPrice);
        if (formData.displayPrice && parseFloat(formData.displayPrice) > 0) submitData.append('displayPrice', formData.displayPrice);
        submitData.append('preparationType', formData.preparationType || 'made_to_order');
        if (formData.preparationType === 'made_to_order') {
          submitData.append('readyQuantity', '');
        } else if (formData.readyQuantity !== '' && formData.readyQuantity !== null && formData.readyQuantity !== undefined) {
          submitData.append('readyQuantity', String(formData.readyQuantity));
        } else if (formData.preparationType === 'both') {
          submitData.append('readyQuantity', '5');
        }
        submitData.append('preparationTimeMinutes', String(formData.preparationType === 'ready' ? (Number(formData.preparationTimeMinutes) || 5) : formData.preparationTimeMinutes));

        // Additional fields
        const tags = (formData.tags || '').split(',').map(x => x.trim()).filter(Boolean);
        submitData.append('tags', JSON.stringify(tags));

        // ingredients
        const ingredients = (formData.ingredients || '').split('\n').map(x => x.trim()).filter(Boolean);
        submitData.append('ingredients', JSON.stringify(ingredients));

        // Other fields
        submitData.append('estimatedServings', formData.estimatedServings || '1 person');
        submitData.append('spiceLevel', formData.spiceLevel || 'none');
        submitData.append('isFeatured', String(formData.isFeatured));
        submitData.append('minOrderQty', String(formData.minOrderQty || 1));
        if (formData.maxOrderQty) submitData.append('maxOrderQty', String(formData.maxOrderQty));

        // Optional vendor location/name overrides if already present on record
        if (formData.kitchenVendor?.trim()) submitData.append('kitchenVendor', formData.kitchenVendor.trim());
        if (formData.vendorLocation?.trim()) submitData.append('vendorLocation', formData.vendorLocation.trim());
        if (formData.vendorLat) submitData.append('vendorLat', String(formData.vendorLat));
        if (formData.vendorLng) submitData.append('vendorLng', String(formData.vendorLng));
        if (apiType === 'product') {
          submitData.append('sellerId', String(forcedVendorId || formData.vendor || initialProduct?.vendor || currentUser?.id || ''));
        }
        submitData.append('vendor', String(forcedVendorId || formData.vendor || initialProduct?.vendor || currentUser?.id || ''));
        submitData.append('isAvailable', 'true'); // Force true to avoid legacy locks
        submitData.append('isActive', listMode ? 'true' : String(formData.isActive));

        // Attach main image file if provided (only for new uploads)
        if (formData.mainImage instanceof File) {
          submitData.append('mainImage', formData.mainImage);
        }

        // Add gallery images (new uploads)
        if (formData.newGalleryFiles && formData.newGalleryFiles.length > 0) {
          formData.newGalleryFiles.forEach(file => {
            submitData.append('galleryImages', file);
          });
        }

        // Preserve existing gallery images (sent even if empty to allow deletions)
        submitData.append('existingGalleryImages', JSON.stringify(formData.galleryImages || []));

        // Add size variants
        if (formData.sizeVariants && formData.sizeVariants.length > 0) {
          submitData.append('sizeVariants', JSON.stringify(formData.sizeVariants));
        }

        // Add combo options
        submitData.append('isComboOption', String(formData.isComboOption));
        if (formData.comboOptions && formData.comboOptions.length > 0) {
          submitData.append('comboOptions', JSON.stringify(formData.comboOptions));
        }

        // Marketing Configuration
        submitData.append('marketingEnabled', String(formData.marketingEnabled || false));
        submitData.append('marketingCommissionType', formData.marketingCommissionType || 'flat');
        submitData.append('marketingCommission', String(formData.marketingCommission || 0));
        submitData.append('marketingDuration', String(formData.marketingDuration || 30));
        submitData.append('marketingStartDate', formData.marketingStartDate || '');
        submitData.append('marketingEndDate', formData.marketingEndDate || '');
      }

      // [NEW] If listing mechanism is triggered (Admin approving pending item)
      if (listMode) {
        console.log('🚀 LIST MODE: Forcing item to APPROVED and reviewStatus to APPROVED');
        if (submitData instanceof FormData) {
          submitData.append('approved', 'true');
          submitData.append('reviewStatus', 'approved');
        } else {
          submitData.approved = true;
          submitData.reviewStatus = 'approved';
        }
      }

      // Enhanced Save Logic
      if (isEditMode) {
        if (id) {
          console.log('🔄 UPDATE mode - ID:', id);
          if (apiType === 'product') {
            response = await productApi.update(id, submitData);
          } else {
            response = await fastFoodService.updateFastFood(id, submitData);
          }
        } else {
          console.error('❌ CRITICAL ERROR: Edit mode but ID is missing', { initialProduct, id });
          toast({
            title: 'Error',
            description: 'Cannot update: Product ID is missing. Check console for details.',
            variant: 'destructive',
          });
          setLoading(false);
          return;
        }
      } else {
        console.log('✨ CREATE mode - No ID or listing mode');
        if (apiType === 'product') {
          response = await productApi.create(submitData);
        } else {
          response = await fastFoodService.createFastFood(submitData);
        }
      }

      console.log('📦 API Response:', response);

      if (response.success || response?.data?.success) {
        console.log('✅ SUCCESS BLOCK ENTERED');
        const savedData = response.data?.data || response.data;
        setSavedItem(savedData);

        // Immediately bust client persistent caches so Home / FastFoodDetails show updates right away
        try {
          localStorage.removeItem('home_data_v20_critical_refresh_personal');
          localStorage.removeItem('home_data_v20_critical_refresh_marketing');
          const targetId = savedData?.id || id;
          if (apiType === 'product' && targetId) {
            localStorage.removeItem(`product_detail_${targetId}`);
          } else if (targetId) {
            localStorage.removeItem(`fastfood_detail_${targetId}`);
          }
        } catch (_) { }

        if (onAfterSave) {
          onAfterSave(savedData);
        }

        // Show success dialog
        const isSuperAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'admin' || currentUser?.role === 'super_admin';

        setModalConfig({
          type: 'success',
          title: listMode ? 'Item Listed Successfully!' : 'Success!',
          description: listMode
            ? `"${formData.name}" has been approved and is now live on the platform.`
            : `Item "${formData.name}" has been saved successfully.`
        });
        setShowModal(true);
        clearDraft(); // Clear draft on successful save
      } else {
        console.error('❌ SUCCESS CHECK FAILED', response);
        const failMsg = response.message || 'Server returned success: false';
        toast({ title: 'Submission Failed', description: failMsg, variant: 'destructive', duration: 5000 });
        throw new Error(failMsg);
      }
    } catch (error) {
      console.error('Form submission error:', error);

      let errorMessage = error.response?.data?.message || error.message || 'Unknown error';

      // Enhanced error handling
      if (error.response?.data?.details?.fields || error.response?.data?.missing) {
        const missingFields = error.response.data?.details?.fields || error.response.data?.missing;
        if (Array.isArray(missingFields) && missingFields.length > 0) {
          errorMessage = `${error.response.data.message || 'Validation failed'}: Missing ${missingFields.join(', ')}`;
        }
      } else if (error.response?.data?.errors && Array.isArray(error.response.data.errors)) {
        const fieldErrors = error.response.data.errors.map(e => `${e.field || e.path}: ${e.message}`).join(', ');
        if (fieldErrors) {
          errorMessage = `${error.response.data.message || 'Validation failed'}: ${fieldErrors}`;
        }
      }

      // Authentication handling
      if (error.response?.status === 401) {
        errorMessage = 'Your session has expired. Please log in again.';
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setTimeout(() => navigate('/login'), 2000);
      } else if (error.response?.status === 403) {
        errorMessage = 'You do not have permission to perform this action.';
      }

      // Set and show error dialog
      setModalConfig({
        type: 'error',
        title: 'Error Saving Item',
        description: errorMessage
      });
      setShowModal(true);

      toast({
        title: 'Error Saving Item',
        description: errorMessage,
        variant: 'destructive',
        duration: 5000
      });
    } finally {
      setLoading(false);
    }
  };

  // Show loading spinner during authentication
  if (authLoading) {
    console.log('FastFoodForm: Showing auth loading state');
    return (
      <div className="flex justify-center items-center h-64">
        <FaSpinner className="animate-spin text-blue-500 text-2xl" />
        <span className="ml-2">Authenticating...</span>
      </div>
    );
  }

  if (pageLoading) {
    console.log('FastFoodForm: Showing page loading state');
    return (
      <div className="flex justify-center items-center h-64">
        <FaSpinner className="animate-spin text-blue-500 text-2xl" />
        <span className="ml-2">Loading item details...</span>
      </div>
    );
  }

  if (subcategoriesLoading) {
    console.log('FastFoodForm: Showing subcategories loading state');
    return (
      <div className="bg-white rounded-lg shadow px-3 py-4 sm:p-6">
        <div className="flex items-center mb-6">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            className="mr-4"
          >
            <FaArrowLeft />
          </Button>
          <h1 className="text-2xl font-bold text-gray-800">
            {isEditMode ? 'Edit FastFood Item' : 'Create FastFood Item'}
          </h1>
        </div>
        <div className="flex justify-center items-center h-32">
          <FaSpinner className="animate-spin text-orange-500 text-2xl" />
          <span className="ml-2">Loading food categories...</span>
        </div>
      </div>
    );
  }


  /* 
   * Non-blocking Warning: If no subcategories found, we still render the form 
   * but the category dropdown might be empty.
   */
  if (foodSubcategories.length === 0 && !loading && !subcategoriesLoading) {
    console.warn('FastFoodForm: No food subcategories found, but proceeding to render form.');
  }

  console.log('FastFoodForm: Rendering main form');

  return (
    <div className="bg-white rounded-lg shadow px-3 py-4 sm:p-6 mx-2 sm:mx-0">
      <div className="flex items-center mb-6">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          className="mr-4"
        >
          <FaArrowLeft />
        </Button>
        <h1 className="text-2xl font-bold text-gray-800">
          {isEditMode ? 'Edit FastFood Item' : 'Create FastFood Item'}
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">


        {(isViewMode || (isAdmin && vendorInfo)) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Vendor Information Card */}
            <div className="bg-blue-50 rounded-lg p-3 sm:p-4 border border-blue-100 shadow-sm">
              <h3 className="text-sm font-bold text-blue-900 mb-2 flex items-center">
                <span className="mr-2">👤</span>
                Vendor Information
              </h3>
              <div className="space-y-1">
                <div className="flex justify-between items-center py-1 border-b border-blue-100">
                  <span className="text-sm font-medium text-blue-800">Owner Name:</span>
                  <span className="text-sm text-gray-700">{vendorInfo?.name || 'N/A'}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-blue-100">
                  <span className="text-sm font-medium text-blue-800">Phone:</span>
                  <span className="text-sm text-gray-700">{vendorInfo?.phone || 'N/A'}</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-sm font-medium text-blue-800">Email:</span>
                  <span className="text-sm text-gray-700">{vendorInfo?.email || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Inventory Status Card */}
            <div className="bg-green-50 rounded-lg p-3 sm:p-4 border border-green-100 shadow-sm">
              <h3 className="text-sm font-bold text-green-900 mb-2 flex items-center">
                <span className="mr-2">📦</span>
                Inventory Status
              </h3>
              <div className="space-y-1">
                <div className="flex justify-between items-center py-1 border-b border-green-100">
                  <span className="text-sm font-medium text-green-800">Current Status:</span>
                  <span className={`text - sm font - bold ${formData.isActive ? 'text-green-600' : 'text-red-600'} `}>
                    {formData.isActive ? 'Available' : 'Unavailable'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-sm font-medium text-green-800">Daily Order Limit:</span>
                  <span className="text-sm text-gray-700">{formData.dailyLimit || 'No limit set'}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-t border-green-100 pt-2">
                  <span className="text-sm font-medium text-green-800">Min Order Qty:</span>
                  <span className="text-sm text-gray-700">{formData.minOrderQty || 1}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Admin-only Provider Selection */}
        {isAdmin && (
          <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-200/50 mb-6 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center">
                <Shield className="text-white w-4 h-4" />
              </div>
              <h3 className="text-sm font-black text-blue-900 uppercase tracking-wider">Administrative Overrides</h3>
            </div>
            <div>
              <Label htmlFor="vendor" className="text-xs font-bold text-blue-700 uppercase">Seller ID (Act on behalf of)</Label>
              <select
                id="vendor"
                name="vendor"
                value={formData.vendor || ''}
                onChange={handleInputChange}
                className="w-full h-10 rounded-md border border-blue-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="">Select Provider (Current: {formData.vendor || 'Self'})</option>
                {sellers.map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {seller.name} ({seller.email})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-blue-600 mt-1 italic">Leave as "Select Provider" to keep current owner or assign to yourself (Admin). Provide a valid User ID to assign this product to a specific seller.</p>
            </div>
          </div>
        )}

        {/* 1. Core Dish Essentials */}
        <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>🍽️</span>
              <span>Dish Essentials</span>
            </h3>
            <span className="text-[11px] font-semibold text-gray-400">* Required fields</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Item Name *</Label>
              <Input
                id="name"
                name="name"
                value={formData.name || ''}
                onChange={handleInputChange}
                placeholder="e.g., Chicken Shawarma Wrap"
                required
                disabled={isViewMode}
                maxLength={50}
              />
              <div className="flex justify-between mt-1">
                <p className="text-[10px] text-gray-500">Clear, concise dish name</p>
                <p className={`text-[10px] font-bold ${(formData.name?.length || 0) >= 45 ? 'text-red-500' : 'text-gray-400'}`}>
                  {formData.name?.length || 0}/50
                </p>
              </div>
            </div>

            <div>
              <Label htmlFor="category">Food Category *</Label>
              <select
                id="category"
                name="category"
                value={formData.category}
                onChange={(e) => {
                  const selectedName = e.target.value;
                  const selectedSubcat = foodSubcategories.find(s => s.name === selectedName);
                  setFormData(prev => ({
                    ...prev,
                    category: selectedName,
                    subcategoryId: selectedSubcat ? selectedSubcat.id : ''
                  }));
                }}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white text-gray-900 font-semibold text-sm cursor-pointer"
                required
                disabled={isViewMode}
              >
                <option value="">Select a category</option>
                {foodSubcategories.length > 0 && foodSubcategories.map(cat => (
                  <option key={cat.id || cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="shortDescription">
                Short Tagline <span className="text-gray-400 font-normal text-xs">(Optional)</span>
              </Label>
              <Input
                id="shortDescription"
                name="shortDescription"
                value={formData.shortDescription}
                onChange={handleInputChange}
                placeholder="Quick 1-line summary (auto-filled if blank)"
                disabled={isViewMode}
              />
            </div>
            <div>
              <Label htmlFor="description">
                Full Description <span className="text-gray-400 font-normal text-xs">(Optional)</span>
              </Label>
              <Textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={2}
                placeholder="Describe portion, taste, or what is included..."
                disabled={isViewMode}
              />
            </div>
          </div>
        </div>

        {/* 2. Pricing & Preparation */}
        <div className="bg-indigo-50/60 rounded-xl p-5 border border-indigo-100 space-y-5">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <span>💰</span>
            <span>Pricing & Preparation</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="basePrice">Base Price (KES) *</Label>
              <Input id="basePrice" name="basePrice" type="number" value={formData.basePrice} onChange={handleInputChange} required min="0" step="0.01" placeholder="e.g. 250" disabled={isViewMode} title="Seller payout base price" />
            </div>
            {!isSellerContext ? (
              <>
                <div>
                  <Label htmlFor="displayPrice">Display Price (KES) *</Label>
                  <Input id="displayPrice" name="displayPrice" type="number" value={formData.displayPrice} onChange={handleInputChange} required min="0" step="0.01" disabled={isViewMode} className="border-blue-300 focus:ring-blue-500" title="Customer-facing selling price" />
                </div>
                <div>
                  <Label htmlFor="discountPercentage">Discount % <span className="text-gray-400 font-normal">(Optional)</span></Label>
                  <Input id="discountPercentage" name="discountPercentage" type="number" value={formData.discountPercentage} onChange={handleInputChange} placeholder="0-100" min="0" max="100" disabled={isViewMode} />
                </div>
                <div>
                  <Label htmlFor="discountPrice" className="text-blue-700 font-bold">Final Price (KES)</Label>
                  <Input id="discountPrice" name="discountPrice" type="number" value={formData.discountPrice} readOnly disabled className="bg-blue-100 border-blue-200 font-bold text-blue-900" />
                </div>
              </>
            ) : (
              <div>
                <Label htmlFor="discountPercentage">Discount % <span className="text-gray-400 font-normal">(Optional)</span></Label>
                <Input id="discountPercentage" name="discountPercentage" type="number" value={formData.discountPercentage} onChange={handleInputChange} placeholder="0-100" min="0" max="100" disabled={isViewMode} />
              </div>
            )}
          </div>

          {/* Preparation Mode Selector */}
          <div>
            <Label className="text-sm font-semibold text-gray-800 mb-2 block">
              Food Preparation Mode *
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div
                onClick={() => {
                  if (!isViewMode) {
                    setFormData(prev => ({
                      ...prev,
                      preparationType: 'ready',
                      readyQuantity: prev.readyQuantity || '10',
                      preparationTimeMinutes: prev.preparationTimeMinutes || '5'
                    }));
                  }
                }}
                className={`p-3 rounded-xl border-2 transition-all flex items-start gap-2.5 select-none ${formData.preparationType === 'ready'
                  ? 'border-emerald-500 bg-emerald-50 shadow-sm'
                  : 'border-gray-200 bg-white hover:border-gray-300'
                  } ${isViewMode ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span className="text-xl mt-0.5">⚡</span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-gray-900 text-sm">Ready to Eat</h4>
                    <input type="radio" checked={formData.preparationType === 'ready'} onChange={() => { }} className="text-emerald-600 h-4 w-4" disabled={isViewMode} />
                  </div>
                  <p className="text-[11px] text-gray-600 mt-0.5">Already cooked & packed for instant dispatch.</p>
                </div>
              </div>

              <div
                onClick={() => {
                  if (!isViewMode) {
                    setFormData(prev => ({
                      ...prev,
                      preparationType: 'made_to_order',
                      readyQuantity: '',
                      preparationTimeMinutes: prev.preparationTimeMinutes && prev.preparationTimeMinutes !== '5' ? prev.preparationTimeMinutes : '20'
                    }));
                  }
                }}
                className={`p-3 rounded-xl border-2 transition-all flex items-start gap-2.5 select-none ${formData.preparationType === 'made_to_order'
                  ? 'border-orange-500 bg-orange-50 shadow-sm'
                  : 'border-gray-200 bg-white hover:border-gray-300'
                  } ${isViewMode ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span className="text-xl mt-0.5">👨‍🍳</span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-gray-900 text-sm">Prepared on Order</h4>
                    <input type="radio" checked={formData.preparationType === 'made_to_order'} onChange={() => { }} className="text-orange-600 h-4 w-4" disabled={isViewMode} />
                  </div>
                  <p className="text-[11px] text-gray-600 mt-0.5">Cooked fresh when ordered.</p>
                </div>
              </div>

              <div
                onClick={() => {
                  if (!isViewMode) {
                    setFormData(prev => ({
                      ...prev,
                      preparationType: 'both',
                      readyQuantity: Number(prev.readyQuantity) > 0 ? String(prev.readyQuantity) : '5',
                      preparationTimeMinutes: prev.preparationTimeMinutes && prev.preparationTimeMinutes !== '5' ? prev.preparationTimeMinutes : '20'
                    }));
                  }
                }}
                className={`p-3 rounded-xl border-2 transition-all flex items-start gap-2.5 select-none ${formData.preparationType === 'both'
                  ? 'border-blue-500 bg-blue-50 shadow-sm'
                  : 'border-gray-200 bg-white hover:border-gray-300'
                  } ${isViewMode ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span className="text-xl mt-0.5">🔄</span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-gray-900 text-sm">Both (Flexible)</h4>
                    <input type="radio" checked={formData.preparationType === 'both'} onChange={() => { }} className="text-blue-600 h-4 w-4" disabled={isViewMode} />
                  </div>
                  <p className="text-[11px] text-gray-600 mt-0.5">Offer ready stock & cooked-to-order.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="preparationTimeMinutes">
                {formData.preparationType === 'ready' ? 'Pack Time (mins)' : 'Prep & Cook Time (mins) *'}
              </Label>
              <Input
                id="preparationTimeMinutes"
                name="preparationTimeMinutes"
                type="number"
                value={formData.preparationTimeMinutes}
                onChange={handleInputChange}
                required={formData.preparationType !== 'ready'}
                min="0"
                placeholder={formData.preparationType === 'ready' ? '5' : '20'}
                disabled={isViewMode}
              />
            </div>

            {(formData.preparationType === 'ready' || formData.preparationType === 'both') && (
              <div>
                <Label htmlFor="readyQuantity">
                  Ready Portions in Stock <span className="text-gray-400 font-normal">(Optional)</span>
                </Label>
                <Input
                  id="readyQuantity"
                  name="readyQuantity"
                  type="number"
                  value={formData.readyQuantity}
                  onChange={handleInputChange}
                  min="0"
                  placeholder="e.g. 10"
                  disabled={isViewMode}
                  className="border-emerald-300 focus:ring-emerald-500 bg-white"
                />
              </div>
            )}
          </div>
        </div>

        {/* 3. Photos (Main Required + Optional Gallery) */}
        <div className="bg-purple-50/50 rounded-xl p-5 border border-purple-100 space-y-4">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <span>📸</span>
            <span>Photos</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div>
              <Label>Main Photo <span className="text-red-500">*</span></Label>
              <div className="mt-2 flex items-center gap-4">
                <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center overflow-hidden border-2 border-gray-200 flex-shrink-0">
                  {imagePreview ? (
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center text-gray-400">
                      <FaUpload className="text-xl mb-1" />
                      <span className="text-[10px] uppercase font-bold">Main</span>
                    </div>
                  )}
                </div>
                {!isViewMode && (
                  <div className="flex-1 min-w-0">
                    <Input id="mainImage" name="mainImage" type="file" onChange={handleFileChange} accept="image/*" className="text-xs" />
                    <p className="text-[11px] text-gray-500 mt-1.5">Primary menu card photo (JPG, PNG, WEBP)</p>
                  </div>
                )}
              </div>
            </div>

            <div>
              <Label htmlFor="galleryImages">
                Extra Gallery Photos <span className="text-gray-400 font-normal text-xs">(Optional, up to 3)</span>
              </Label>
              {!isViewMode && (
                <Input
                  id="galleryImages"
                  name="galleryImages"
                  type="file"
                  multiple
                  accept="image/*"
                  className="mt-2 text-xs"
                  onChange={(e) => {
                    const files = Array.from(e.target.files);
                    if (files.length > 0) {
                      const availableSlots = 3 - galleryPreviews.length;
                      if (availableSlots <= 0) {
                        toast({ title: 'Limit Reached', description: 'Maximum 3 gallery images allowed.', variant: 'destructive' });
                        e.target.value = '';
                        return;
                      }
                      const filesToAdd = files.slice(0, availableSlots);
                      if (files.length > availableSlots) {
                        toast({ title: 'Note', description: `Only ${availableSlots} more image(s) allowed.` });
                      }
                      const newPreviews = filesToAdd.map(file => ({
                        url: URL.createObjectURL(file),
                        isFile: true,
                        original: file
                      }));
                      setGalleryPreviews(prev => [...prev, ...newPreviews]);
                      setFormData(prev => ({
                        ...prev,
                        newGalleryFiles: [...(prev.newGalleryFiles || []), ...filesToAdd]
                      }));
                    }
                    e.target.value = '';
                  }}
                />
              )}

              {galleryPreviews.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 mt-3">
                  {galleryPreviews.map((preview, index) => (
                    <div key={index} className="relative group aspect-square bg-white rounded-lg overflow-hidden border border-gray-200">
                      <img src={preview.url} alt={`Gallery ${index + 1}`} className="w-full h-full object-cover" />
                      {!isViewMode && (
                        <button
                          type="button"
                          onClick={async () => {
                            const previewToRemove = galleryPreviews[index];
                            if (!previewToRemove.isFile && previewToRemove.original && previewToRemove.original.startsWith('/uploads')) {
                              try {
                                await api.delete('/upload/file', { data: { url: previewToRemove.original } });
                              } catch (err) {
                                console.warn('[FastFoodForm] Permanent deletion failed:', err.message);
                              }
                            }
                            setGalleryPreviews(prev => prev.filter((_, i) => i !== index));
                            if (previewToRemove.isFile) {
                              setFormData(prev => ({ ...prev, newGalleryFiles: prev.newGalleryFiles.filter(f => f !== previewToRemove.original) }));
                            } else {
                              setFormData(prev => ({ ...prev, galleryImages: prev.galleryImages.filter(img => img !== previewToRemove.original) }));
                            }
                          }}
                          className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow"
                          title="Remove image"
                        >
                          <FaTimes size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. Optional Rich Details (Collapsible Accordions) */}
        {/* Accordion A: Sizes, Combos & Portions */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setShowVariantsSection(prev => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span>📏</span>
              <div>
                <p className="text-sm font-bold text-gray-900">Sizes, Combos & Portions <span className="text-xs font-normal text-gray-400">(Optional)</span></p>
                <p className="text-[11px] text-gray-500">Add small/large sizes, combo bundles, servings, or max order limit</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {(formData.sizeVariants?.length > 0 || formData.isComboOption) && (
                <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-[10px] font-bold">
                  {formData.sizeVariants.length} sizes{formData.isComboOption ? ` • ${formData.comboOptions.length} combos` : ''}
                </span>
              )}
              {showVariantsSection ? <FaChevronUp className="text-gray-400 text-xs" /> : <FaChevronDown className="text-gray-400 text-xs" />}
            </div>
          </button>

          {showVariantsSection && (
            <div className="p-5 pt-2 border-t border-gray-100 space-y-6 bg-gray-50/40">
              {/* Order Limits & Servings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="estimatedServings">Estimated Servings</Label>
                  <select
                    id="estimatedServings"
                    name="estimatedServings"
                    value={formData.estimatedServings || '1 person'}
                    onChange={handleInputChange}
                    disabled={isViewMode}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm font-medium"
                  >
                    <option value="1 person">1 person</option>
                    <option value="2-3 people">2-3 people</option>
                    <option value="4+ people">4+ people</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="minOrderQty">Min Order Qty</Label>
                  <Input id="minOrderQty" name="minOrderQty" type="number" value={formData.minOrderQty} onChange={handleInputChange} min="1" disabled={isViewMode} />
                </div>
                <div>
                  <Label htmlFor="maxOrderQty">Max Order Qty</Label>
                  <Input id="maxOrderQty" name="maxOrderQty" type="number" value={formData.maxOrderQty} onChange={handleInputChange} min={formData.minOrderQty || 1} placeholder="Unlimited" disabled={isViewMode} />
                </div>
              </div>

              {/* Size Variants */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="font-bold text-gray-800">Size Variants</Label>
                  {!isViewMode && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        sizeVariants: [...prev.sizeVariants, { name: '', basePrice: '', displayPrice: '', discountPercentage: 0, discountPrice: '', price: '', description: '', isAvailable: true }]
                      }))}
                    >
                      + Add Size
                    </Button>
                  )}
                </div>
                {formData.sizeVariants.map((variant, index) => {
                  const base = parseFloat(variant.basePrice || variant.price || 0);
                  const display = parseFloat(variant.displayPrice || 0);
                  const discount = parseFloat(variant.discountPercentage || 0);
                  const final = (discount > 0 ? display * (1 - discount / 100) : display).toFixed(2);
                  return (
                    <div key={index} className="bg-white rounded-xl p-4 border border-orange-100 relative">
                      {!isViewMode && (
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, sizeVariants: prev.sizeVariants.filter((_, i) => i !== index) }))}
                          className="absolute top-2 right-2 text-red-500 hover:text-red-700 p-1"
                          title="Remove size"
                        >
                          <FaTimes size={13} />
                        </button>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pr-5">
                        <div>
                          <Label className="text-[10px] uppercase font-bold text-gray-400">Size Name</Label>
                          <Input
                            value={variant.name}
                            onChange={(e) => {
                              const next = [...formData.sizeVariants];
                              next[index].name = e.target.value;
                              setFormData(prev => ({ ...prev, sizeVariants: next }));
                            }}
                            placeholder="Small, Large"
                            disabled={isViewMode}
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] uppercase font-bold text-orange-600">Base Price (KES)</Label>
                          <Input
                            type="number"
                            value={variant.basePrice || variant.price}
                            onChange={(e) => {
                              const next = [...formData.sizeVariants];
                              const val = e.target.value;
                              next[index].basePrice = val;
                              next[index].price = val;
                              if (isSellerContext) {
                                const disc = parseFloat(next[index].discountPercentage || 0);
                                next[index].discountPrice = (parseFloat(val || 0) * (1 - disc / 100)).toFixed(2);
                              }
                              setFormData(prev => ({ ...prev, sizeVariants: next }));
                            }}
                            min="0"
                            step="0.01"
                            disabled={isViewMode}
                          />
                        </div>
                        {!isSellerContext ? (
                          <>
                            <div>
                              <Label className="text-[10px] uppercase font-bold text-blue-600">Display Price</Label>
                              <Input
                                type="number"
                                value={variant.displayPrice}
                                onChange={(e) => {
                                  const next = [...formData.sizeVariants];
                                  next[index].displayPrice = e.target.value;
                                  const disc = parseFloat(next[index].discountPercentage || 0);
                                  next[index].discountPrice = (parseFloat(e.target.value || 0) * (1 - disc / 100)).toFixed(2);
                                  setFormData(prev => ({ ...prev, sizeVariants: next }));
                                }}
                                disabled={isViewMode}
                              />
                            </div>
                            <div>
                              <Label className="text-[10px] uppercase font-bold text-gray-400">Discount %</Label>
                              <Input
                                type="number"
                                value={variant.discountPercentage}
                                onChange={(e) => {
                                  const next = [...formData.sizeVariants];
                                  next[index].discountPercentage = e.target.value;
                                  const disp = parseFloat(next[index].displayPrice || 0);
                                  next[index].discountPrice = (disp * (1 - parseFloat(e.target.value || 0) / 100)).toFixed(2);
                                  setFormData(prev => ({ ...prev, sizeVariants: next }));
                                }}
                                min="0"
                                max="100"
                                disabled={isViewMode}
                              />
                            </div>
                            <div>
                              <Label className="text-[10px] uppercase font-bold text-gray-400">Final Price</Label>
                              <div className="h-9 flex items-center px-3 bg-gray-100 rounded-md text-blue-800 font-bold text-xs">
                                KES {variant.discountPrice || final || base}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div>
                            <Label className="text-[10px] uppercase font-bold text-gray-400">Discount %</Label>
                            <Input
                              type="number"
                              value={variant.discountPercentage}
                              onChange={(e) => {
                                const next = [...formData.sizeVariants];
                                next[index].discountPercentage = e.target.value;
                                const b = parseFloat(next[index].basePrice || next[index].price || 0);
                                next[index].discountPrice = (b * (1 - parseFloat(e.target.value || 0) / 100)).toFixed(2);
                                setFormData(prev => ({ ...prev, sizeVariants: next }));
                              }}
                              min="0"
                              max="100"
                              disabled={isViewMode}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Combo Options */}
              <div className="space-y-3 pt-2 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-bold text-gray-800 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      id="isComboOption"
                      name="isComboOption"
                      checked={formData.isComboOption}
                      onChange={handleInputChange}
                      className="h-4 w-4 text-purple-600 rounded border-gray-300"
                      disabled={isViewMode}
                    />
                    Offer Combo Meal Options
                  </label>
                  {formData.isComboOption && !isViewMode && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        comboOptions: [...prev.comboOptions, { name: '', items: [], basePrice: '', displayPrice: '', discountPercentage: 0, discountPrice: '' }]
                      }))}
                    >
                      + Add Combo
                    </Button>
                  )}
                </div>

                {formData.isComboOption && formData.comboOptions.map((combo, index) => (
                  <div key={index} className="bg-white rounded-xl p-4 border border-purple-100">
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                      <div className="md:col-span-2">
                        <Label className="text-xs">Combo Name</Label>
                        <Input
                          value={combo.name}
                          onChange={(e) => {
                            const next = [...formData.comboOptions];
                            next[index].name = e.target.value;
                            setFormData(prev => ({ ...prev, comboOptions: next }));
                          }}
                          placeholder="e.g., Family Pack"
                          disabled={isViewMode}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs">Included Items (comma-separated)</Label>
                        <Input
                          value={Array.isArray(combo.items) ? combo.items.join(', ') : (combo.items || '')}
                          onChange={(e) => {
                            const next = [...formData.comboOptions];
                            next[index].items = e.target.value;
                            setFormData(prev => ({ ...prev, comboOptions: next }));
                          }}
                          onBlur={(e) => {
                            const next = [...formData.comboOptions];
                            next[index].items = e.target.value.split(',').map(i => i.trim()).filter(Boolean);
                            setFormData(prev => ({ ...prev, comboOptions: next }));
                          }}
                          placeholder="Burger, Fries, Soda"
                          disabled={isViewMode}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Base Price (KES)</Label>
                        <Input
                          type="number"
                          value={combo.basePrice || combo.price}
                          onChange={(e) => {
                            const next = [...formData.comboOptions];
                            const val = e.target.value;
                            next[index].basePrice = val;
                            next[index].price = val;
                            if (isSellerContext) {
                              const disc = parseFloat(next[index].discountPercentage || 0);
                              next[index].discountPrice = (parseFloat(val || 0) * (1 - disc / 100)).toFixed(2);
                            }
                            setFormData(prev => ({ ...prev, comboOptions: next }));
                          }}
                          min="0"
                          step="0.01"
                          disabled={isViewMode}
                        />
                      </div>
                      {!isSellerContext && (
                        <div>
                          <Label className="text-xs text-blue-600">Display Price</Label>
                          <Input
                            type="number"
                            value={combo.displayPrice}
                            onChange={(e) => {
                              const next = [...formData.comboOptions];
                              next[index].displayPrice = e.target.value;
                              const disc = parseFloat(next[index].discountPercentage || 0);
                              next[index].discountPrice = (parseFloat(e.target.value || 0) * (1 - disc / 100)).toFixed(2);
                              setFormData(prev => ({ ...prev, comboOptions: next }));
                            }}
                            min="0"
                            step="0.01"
                            disabled={isViewMode}
                          />
                        </div>
                      )}
                      {!isViewMode && (
                        <div className="flex items-end">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => setFormData(prev => ({ ...prev, comboOptions: prev.comboOptions.filter((_, i) => i !== index) }))}
                            className="w-full"
                          >
                            Remove
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Accordion B: Ingredients & Spice Level */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setShowNutritionSection(prev => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span>🥗</span>
              <div>
                <p className="text-sm font-bold text-gray-900">Ingredients & Spice Level <span className="text-xs font-normal text-gray-400">(Optional)</span></p>
                <p className="text-[11px] text-gray-500">Key ingredients and spice preference</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {formData.ingredients?.trim() && (
                <span className="px-2 py-0.5 bg-teal-100 text-teal-800 rounded-full text-[10px] font-bold">
                  Ingredients
                </span>
              )}
              {showNutritionSection ? <FaChevronUp className="text-gray-400 text-xs" /> : <FaChevronDown className="text-gray-400 text-xs" />}
            </div>
          </button>

          {showNutritionSection && (
            <div className="p-5 pt-2 border-t border-gray-100 space-y-5 bg-teal-50/30">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <Label htmlFor="ingredients">Ingredients (one per line)</Label>
                  <Textarea
                    id="ingredients"
                    name="ingredients"
                    value={formData.ingredients}
                    onChange={handleInputChange}
                    rows={3}
                    placeholder="Chicken breast (200g)&#10;Garlic sauce&#10;Pita bread"
                    disabled={isViewMode}
                  />
                </div>
                <div>
                  <Label htmlFor="spiceLevel">Spice Level</Label>
                  <select
                    id="spiceLevel"
                    name="spiceLevel"
                    value={formData.spiceLevel || 'none'}
                    onChange={handleInputChange}
                    disabled={isViewMode}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm font-medium mt-1"
                  >
                    <option value="none">None / Not Spicy</option>
                    <option value="mild">Mild</option>
                    <option value="medium">Medium</option>
                    <option value="hot">Hot</option>
                    <option value="extra hot">Extra Hot</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Accordion C: Search Tags & Admin Marketing */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setShowAdvancedDeliverySection(prev => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span>🏷️</span>
              <div>
                <p className="text-sm font-bold text-gray-900">
                  Search Tags{!isSellerContext ? ' & Marketing / Visibility' : ''} <span className="text-xs font-normal text-gray-400">(Optional)</span>
                </p>
                <p className="text-[11px] text-gray-500">Add search keywords{!isSellerContext ? ', featured status & marketing campaign' : ' to help customers find this dish'}</p>
              </div>
            </div>
            {showAdvancedDeliverySection ? <FaChevronUp className="text-gray-400 text-xs" /> : <FaChevronDown className="text-gray-400 text-xs" />}
          </button>

          {showAdvancedDeliverySection && (
            <div className="p-5 pt-2 border-t border-gray-100 space-y-5 bg-blue-50/20">
              <div>
                <Label htmlFor="tags">Search Tags (comma-separated)</Label>
                <Input
                  id="tags"
                  name="tags"
                  value={formData.tags}
                  onChange={handleInputChange}
                  placeholder="popular, crispy, lunch"
                  disabled={isViewMode}
                />
              </div>

              {!isSellerContext && (
                <div className="space-y-4 pt-3 border-t border-gray-200">
                  <div className="flex flex-wrap gap-6">
                    <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        id="isActive"
                        name="isActive"
                        checked={formData.isActive}
                        onChange={handleInputChange}
                        className="h-4 w-4 text-blue-600 rounded"
                        disabled={isViewMode}
                      />
                      Item is Active
                    </label>
                    <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        id="isFeatured"
                        name="isFeatured"
                        checked={formData.isFeatured}
                        onChange={handleInputChange}
                        className="h-4 w-4 text-blue-600 rounded"
                        disabled={isViewMode}
                      />
                      ⭐ Featured Item
                    </label>
                    <label className="flex items-center gap-2 text-sm font-semibold text-purple-800 cursor-pointer">
                      <input
                        type="checkbox"
                        id="marketingEnabled"
                        name="marketingEnabled"
                        checked={formData.marketingEnabled || false}
                        onChange={(e) => setFormData(prev => ({ ...prev, marketingEnabled: e.target.checked }))}
                        className="h-4 w-4 text-purple-600 rounded"
                        disabled={isViewMode}
                      />
                      📈 Enable Marketing Campaign
                    </label>
                  </div>

                  {formData.marketingEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-purple-50 rounded-xl border border-purple-200">
                      <div>
                        <Label htmlFor="marketingCommissionType">Commission Type</Label>
                        <select
                          id="marketingCommissionType"
                          name="marketingCommissionType"
                          value={formData.marketingCommissionType}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 border border-purple-200 rounded-lg bg-white text-sm"
                          disabled={isViewMode}
                        >
                          <option value="percentage">Percentage (%)</option>
                          <option value="flat">Fixed Amount (KES)</option>
                        </select>
                      </div>
                      <div>
                        <Label htmlFor="marketingCommission">Commission</Label>
                        <Input
                          id="marketingCommission"
                          name="marketingCommission"
                          type="number"
                          value={formData.marketingCommission}
                          onChange={handleInputChange}
                          min="0"
                          max={formData.marketingCommissionType === 'percentage' ? 100 : undefined}
                          step="0.01"
                          disabled={isViewMode}
                        />
                      </div>
                      <div>
                        <Label htmlFor="marketingDuration">Duration (days)</Label>
                        <Input
                          id="marketingDuration"
                          name="marketingDuration"
                          type="number"
                          value={formData.marketingDuration}
                          onChange={handleInputChange}
                          min="1"
                          disabled={isViewMode}
                        />
                      </div>
                      <div>
                        <Label htmlFor="marketingStartDate">Start Date</Label>
                        <Input id="marketingStartDate" name="marketingStartDate" type="date" value={formData.marketingStartDate || ''} onChange={handleInputChange} disabled={isViewMode} />
                      </div>
                      <div>
                        <Label htmlFor="marketingEndDate">End Date</Label>
                        <Input id="marketingEndDate" name="marketingEndDate" type="date" value={formData.marketingEndDate || ''} onChange={handleInputChange} disabled={isViewMode} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

  {/* Actions - Integrated Action Bar */ }
  <div className="flex items-center justify-between pt-8 border-t mt-10">
    <Button
      type="button"
      variant="ghost"
      className="text-red-500 hover:text-red-700 hover:bg-red-50"
      onClick={() => setShowClearDialog(true)}
    >
      Clear Form
    </Button>

    <div className="flex items-center space-x-4">
      {!isViewMode && <AutoSaveIndicator lastSaved={lastSaved} />}

      <Button
        type="button"
        variant="outline"
        onClick={() => {
          if (onCancel) onCancel();
          else if (onSuccess) onSuccess();
          else navigate('/dashboard/fastfood');
        }}
        disabled={loading}
      >
        {isViewMode ? 'Back' : 'Cancel'}
      </Button>
      {isViewMode ? (
        <Button
          type="button"
          onClick={() => {
            console.log('🔘 Edit Item button clicked in FastFoodForm. calling onEdit...');
            if (onEdit) onEdit();
            else console.warn('⚠️ No onEdit prop provided to FastFoodForm');
          }}
          className="bg-blue-600 hover:bg-blue-700"
        >
          Edit Item
        </Button>
      ) : (
        <Button
          type="button"
          disabled={loading}
          className="bg-orange-600 hover:bg-orange-700 shadow-md transition-all active:scale-95"
          onClick={(e) => {
            e.preventDefault(); // Safety precaution
            console.log('🔘 Submit button clicked (Manual Handler)');
            draftSubmissionRef.current = false;
            handleSubmit(e); // Trigger the save logic manually
          }}
        >
          {loading ? (
            <>
              <FaSpinner className="animate-spin mr-2" />
              {listMode ? 'Listing...' : 'Saving...'}
            </>
          ) : (
            <>
              {listMode ? <FaCheck className="mr-2" /> : <FaSave className="mr-2" />}
              {listMode ? 'List FastFood' : (isEditMode ? 'Save Changes' : 'Create Item')}
            </>
          )}
        </Button>
      )}
    </div>
  </div>
      </form >

  {/* Changes Dialog */ }
{/* Changes Dialog */ }
<ChangesDialog
  open={showChangesDialog}
  onOpenChange={(isOpen) => {
    console.log('📋 ChangesDialog onOpenChange:', isOpen);
    if (!isOpen) {
      setShowChangesDialog(false);
      setLoading(false); // Reset loading if dialog is closed without confirming
    }
  }}
  onConfirm={async () => {
    try {
      setShowChangesDialog(false);
      await performSave();
    } catch (error) {
      console.error('❌ Error in performSave:', error);
      setLoading(false);
      toast({
        title: 'Error',
        description: 'Save failed: ' + error.message,
        variant: 'destructive',
      });
    }
  }}
  changes={changes}
  itemName={formData.name || 'FastFood Item'}
  title="Review Changes"
  description="Please review the changes below before updating the item."
  actionLabel="Confirm Update"
/>

{/* Standardized Feedback Modal */ }
<SystemFeedbackModal
  open={showModal}
  onOpenChange={setShowModal}
  type={modalConfig.type}
  title={modalConfig.title}
  description={modalConfig.description}
  onConfirm={handleDialogClose}
/>

{/* Clear Confirmation Dialog */ }
<UIDialog open={showClearDialog} onOpenChange={setShowClearDialog}>
  <UIDialogContent>
    <UIDialogHeader>
      <UIDialogTitle>Clear Form?</UIDialogTitle>
      <UIDialogDescription>
        Are you sure you want to clear all data in this form? This action cannot be undone.
      </UIDialogDescription>
    </UIDialogHeader>
    <UIDialogFooter>
      <Button variant="outline" onClick={() => setShowClearDialog(false)}>
        Cancel
      </Button>
      <Button variant="destructive" onClick={performClear}>
        Clear Form
      </Button>
    </UIDialogFooter>
  </UIDialogContent>
</UIDialog>

{/* Validation Error Dialog - shown when listing requirements are not met */ }
<UIDialog open={!!validationError} onOpenChange={(open) => { if (!open) setValidationError(null); }}>
  <UIDialogContent>
    <UIDialogHeader>
      <UIDialogTitle className="flex items-center gap-2 text-red-600">
        <span>⚠️</span>
        <span>{validationError?.title || 'Validation Error'}</span>
      </UIDialogTitle>
      <UIDialogDescription className="text-sm text-gray-700 mt-2">
        {validationError?.description}
      </UIDialogDescription>
    </UIDialogHeader>
    <UIDialogFooter>
      <Button
        onClick={() => {
          const id = validationError?.scrollToId;
          setValidationError(null);
          if (id) {
            setTimeout(() => {
              const el = document.getElementById(id);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.focus();
                el.classList.add('ring-2', 'ring-red-500', 'ring-offset-2');
                setTimeout(() => el.classList.remove('ring-2', 'ring-red-500', 'ring-offset-2'), 2500);
              }
            }, 100);
          }
        }}
      >
        {validationError?.scrollToId ? 'Go to Field' : 'OK'}
      </Button>
    </UIDialogFooter>
  </UIDialogContent>
</UIDialog>
    </div >
  );
};

export default FastFoodForm;