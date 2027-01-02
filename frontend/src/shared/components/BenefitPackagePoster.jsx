import React, { useRef, useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import { Download, X, Copy, Check, FileJson, Sparkles, Smartphone, Monitor } from 'lucide-react';
import { toast } from 'react-toastify';
import { BRAND_LOGO, FOOD_IMAGE, PRODUCTS_IMAGE, SERVICES_IMAGE } from './brandAssets';
import api from '@/shared/services/api';
import { resolveImageUrl } from '@/utils/imageUtils';

const formatBenefitValue = (benefit) => {
  if (!benefit) return '';
  const val = benefit.value;
  if (!val) {
    if (benefit.limitType === 'unlimited') return 'Unlimited';
    return benefit.limitType || 'Active';
  }
  if (typeof val === 'number') return `${val}`;
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    if (val.discountPercent) return `${val.discountPercent}% OFF`;
    if (val.discount) return `${val.discount}% OFF`;
    if (val.amount) return `KES ${val.amount}`;
    if (val.freeDeliveryCount) return `${val.freeDeliveryCount} Free Deliveries`;
    if (val.bonusMeals) return `${val.bonusMeals} Bonus Meals`;
    if (val.responseTime) return `${val.responseTime}h VIP Support`;
    if (val.enabled) return 'Active';
  }
  return benefit.limitType || 'Active';
};

export default function BenefitPackagePoster({ pkg, onClose, onExportJson }) {
  const posterRef = useRef(null);
  const containerRef = useRef(null);
  const [layoutMode, setLayoutMode] = useState('landscape'); // 'landscape' or 'portrait'
  const [zoom, setZoom] = useState(0.75); // Dynamically calculated to fit screen
  const [posterHeight, setPosterHeight] = useState(620);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);

  // Dynamic FastFood & Meal items from database
  const [menuItems, setMenuItems] = useState([]);
  const [featuredFood, setFeaturedFood] = useState({ image: FOOD_IMAGE, name: '' });
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [plans, setPlans] = useState(pkg?.plans || []);

  const pkgType = (pkg?.type || 'meal').toLowerCase();
  const isMealPackage = pkgType === 'meal';
  const isSellerPackage = pkgType === 'seller';
  const benefits = pkg?.benefits || [];
  const publishedPlans = plans.filter(p => p.status === 'Published');
  const displayPlans = publishedPlans.length > 0 ? publishedPlans : plans;

  // Auto-fit function: guarantees the entire poster fits inside the preview viewport without cutoff
  const autoFitZoom = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const availW = Math.max(260, container.clientWidth - 28);
    const availH = Math.max(260, container.clientHeight - 64); // accounts for toolbar & spacing
    const naturalW = layoutMode === 'landscape' ? 960 : 460;
    const naturalH = posterHeight || (layoutMode === 'landscape' ? 620 : 880);

    const fitScale = Math.min(availW / naturalW, availH / naturalH, 1.0);
    const clamped = Math.max(0.35, Math.min(1.0, Number(fitScale.toFixed(2))));
    setZoom(clamped);
  }, [layoutMode, posterHeight]);

  // Measure actual rendered height of poster
  useEffect(() => {
    if (!posterRef.current) return;
    const updateH = () => {
      if (posterRef.current) {
        const h = posterRef.current.offsetHeight;
        if (h > 0) setPosterHeight(h);
      }
    };
    updateH();
    const ro = new ResizeObserver(updateH);
    ro.observe(posterRef.current);
    return () => ro.disconnect();
  }, [layoutMode, menuItems, displayPlans]);

  // Automatically fit on container resize or layout mode change
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(() => {
      autoFitZoom();
    });
    observer.observe(containerRef.current);
    const timer = setTimeout(autoFitZoom, 50);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [autoFitZoom]);

  // Ensure plans are always loaded for the package even if not populated in prop
  useEffect(() => {
    let isMounted = true;
    const fetchPackagePlans = async () => {
      if ((!pkg?.plans || pkg.plans.length === 0) && pkg?.id) {
        try {
          const res = await api.get(`/subscriptions/plans?benefitPackageId=${pkg.id}`);
          const fetched = Array.isArray(res?.data) ? res.data : (res?.data?.data || []);
          if (isMounted && fetched.length > 0) {
            setPlans(fetched);
            return;
          }
        } catch (_) { }

        try {
          const allRes = await api.get('/subscriptions/plans?type=meal');
          const allPlans = Array.isArray(allRes?.data) ? allRes.data : (allRes?.data?.data || []);
          const matched = allPlans.filter(p => p.benefitPackageId === pkg.id);
          if (isMounted) {
            setPlans(matched.length > 0 ? matched : allPlans);
          }
        } catch (e) {
          console.warn('Could not fetch plans for poster:', e);
        }
      } else if (pkg?.plans && pkg.plans.length > 0) {
        setPlans(pkg.plans);
      }
    };

    fetchPackagePlans();
    return () => { isMounted = false; };
  }, [pkg?.id, pkg?.plans]);

  // Dynamic Meal Menu Fetching from Database + Linked Plan Schedules
  useEffect(() => {
    let isMounted = true;
    const fetchDynamicMenu = async () => {
      if (!isMealPackage) return;
      try {
        setLoadingMenu(true);
        // 1. Fetch live fastfood items from the backend database
        const res = await api.get('/fastfood?limit=100&view=public');
        const allFoods = res?.data?.data || (Array.isArray(res?.data) ? res.data : []);

        const foodMap = new Map();
        allFoods.forEach(f => {
          if (f && f.id) foodMap.set(Number(f.id), f);
        });

        // 2. Extract referenced items from linked plans' templateSchedules
        const referencedFoodIds = [];
        const embeddedItems = [];

        (pkg?.plans || []).forEach(plan => {
          let schedule = plan.templateSchedule;
          if (typeof schedule === 'string') {
            try { schedule = JSON.parse(schedule); } catch (_) { schedule = []; }
          }
          if (Array.isArray(schedule)) {
            schedule.forEach(entry => {
              if (entry.fastFoodItemId) referencedFoodIds.push(Number(entry.fastFoodItemId));
              if (Array.isArray(entry.fastFoodItemIds)) {
                entry.fastFoodItemIds.forEach(id => referencedFoodIds.push(Number(id)));
              }
              if (Array.isArray(entry.fastFoodItems)) {
                entry.fastFoodItems.forEach(item => {
                  if (item?.id) {
                    referencedFoodIds.push(Number(item.id));
                    embeddedItems.push(item);
                  }
                });
              }
            });
          }
        });

        // 3. Assemble unique list of meals
        const uniqueIds = Array.from(new Set(referencedFoodIds));
        let selectedFoods = [];

        uniqueIds.forEach(id => {
          if (foodMap.has(id)) {
            selectedFoods.push(foodMap.get(id));
          } else {
            const foundEmbedded = embeddedItems.find(item => Number(item.id) === id);
            if (foundEmbedded) selectedFoods.push(foundEmbedded);
          }
        });

        // Fallback to top database fastfoods if no plan schedule items exist
        if (selectedFoods.length === 0 && allFoods.length > 0) {
          selectedFoods = allFoods;
        }

        if (isMounted) {
          setMenuItems(selectedFoods);

          // Find first item with an authentic food image
          const itemWithImg = selectedFoods.find(f => f.mainImage && !f.mainImage.includes('default-food'));
          if (itemWithImg) {
            const rawUrl = resolveImageUrl(itemWithImg.mainImage);
            // Preload and convert to base64 for 100% reliable html2canvas PNG export without CORS tainting
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
              try {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth || img.width;
                canvas.height = img.naturalHeight || img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                const b64 = canvas.toDataURL('image/jpeg', 0.88);
                if (isMounted) {
                  setFeaturedFood({ image: b64, name: itemWithImg.name });
                }
              } catch (_) {
                if (isMounted) {
                  setFeaturedFood({ image: rawUrl, name: itemWithImg.name });
                }
              }
            };
            img.onerror = () => {
              if (isMounted) {
                setFeaturedFood({ image: FOOD_IMAGE, name: itemWithImg.name });
              }
            };
            img.src = rawUrl;
          }
        }
      } catch (err) {
        console.warn('Could not load dynamic fastfood menu for poster:', err);
      } finally {
        if (isMounted) setLoadingMenu(false);
      }
    };

    fetchDynamicMenu();
    return () => { isMounted = false; };
  }, [pkg?.id, isMealPackage]);

  // Fallback items if database items are empty
  const FALLBACK_CAMPUS_MEALS = [
    { id: 1, name: 'Crispy Chicken Shawarma' },
    { id: 2, name: 'Classic Beef Burger' },
    { id: 3, name: 'Pilau & Stew' },
    { id: 4, name: 'Loaded Cheese Fries' },
    { id: 5, name: 'Chapati (Chapo)' },
    { id: 6, name: 'Fresh Blended Juices' }
  ];
  const displayMenuItems = menuItems.length > 0 ? menuItems : FALLBACK_CAMPUS_MEALS;

  // Dynamic Benefit Categorisation:
  // Column 1: Financial perks (Cashback, Discounts, Savings, Refunds)
  const col1Benefits = benefits.filter(b => {
    const code = (b.featureCode || '').toLowerCase();
    const name = (b.feature?.name || b.featureName || '').toLowerCase();
    const cat = (b.feature?.category || b.category || '').toLowerCase();
    return code.includes('cashback') || code.includes('disc') || code.includes('save') || code.includes('refund') || code.includes('wallet') || name.includes('cashback') || name.includes('discount') || cat.includes('finance');
  });

  // Column 3: Service/Delivery perks (Delivery, VIP support, Priority care)
  const col3Benefits = benefits.filter(b => {
    const code = (b.featureCode || '').toLowerCase();
    const name = (b.feature?.name || b.featureName || '').toLowerCase();
    const cat = (b.feature?.category || b.category || '').toLowerCase();
    return code.includes('deliver') || code.includes('support') || code.includes('vip') || code.includes('care') || code.includes('priority') || name.includes('delivery') || name.includes('support') || cat.includes('delivery');
  });

  // Remaining perks (ensuring no configured benefit is ever omitted)
  const remainingBenefits = benefits.filter(b => !col1Benefits.includes(b) && !col3Benefits.includes(b));

  const handleDownload = async () => {
    if (!posterRef.current) return;
    try {
      setDownloading(true);
      const prevZoom = zoom;
      setZoom(1);
      // Wait for layout update at 100%
      await new Promise(r => setTimeout(r, 60));

      const element = posterRef.current;
      const canvas = await html2canvas(element, {
        scale: 3,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: element.offsetWidth,
        height: element.offsetHeight,
      });

      setZoom(prevZoom);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const suffix = layoutMode === 'landscape' ? 'flyer' : 'story';
      link.download = `comrades360-${pkg.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${pkgType}-${suffix}.png`;
      link.href = dataUrl;
      link.click();
      toast.success('High-resolution poster downloaded successfully!');
    } catch (err) {
      console.error('Failed to generate poster:', err);
      toast.error('Failed to generate poster image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyShareText = () => {
    const perksText = benefits
      .map(b => `• ${b.feature?.name || b.featureName || b.featureCode}: ${formatBenefitValue(b)}`)
      .join('\n');

    const plansText = displayPlans
      .map(p => `• ${p.name}: KES ${p.price ? Math.round(p.price) : ''} ${p.billingCycle ? `(${p.billingCycle})` : ''}`)
      .join('\n');

    const mealsText = displayMenuItems
      .slice(0, 6)
      .map(m => `  ✓ ${m.name}`)
      .join('\n');

    const activeSiteHost = (typeof window !== 'undefined' && window.location.hostname && !window.location.hostname.includes('localhost'))
      ? window.location.hostname.replace(/^www\./, '')
      : 'comrades360.co.ke';
    const activeSiteUrl = `https://${activeSiteHost}`;

    let text = '';
    if (isMealPackage) {
      text = `🍲 COMRADES360 MEAL SUBSCRIPTIONS — ${pkg.name.toUpperCase()}!\n${pkg.description ? pkg.description + '\n' : ''}\n✨ Included Plan Perks & Benefits:\n${perksText}\n\n${displayMenuItems.length > 0 ? `🍽️ Delicious Campus Meals On Rotation:\n${mealsText}\n${displayMenuItems.length > 6 ? `  ...and ${displayMenuItems.length - 6} more student favorites!\n` : ''}\n` : ''}${displayPlans.length > 0 ? `📦 Available On These Subscribed Plans:\n${plansText}\n\n` : ''}✅ Guaranteed hot, fresh meals cooked daily\n✅ Doorstep delivery to your hostel/campus\n✅ Pause, reschedule or cancel anytime with wallet refund\n\n🌐 Subscribe today: ${activeSiteUrl}\n📞 WhatsApp / VIP Hotline: 0757588395\nTogether We Grow! 🎓`;
    } else {
      text = `🔥 COMRADES360 — ${pkg.name.toUpperCase()} (${pkgType.toUpperCase()} PACKAGE)!\n${pkg.description ? pkg.description + '\n' : ''}\n✨ Included Benefits:\n${perksText}\n\n🌐 Visit Us Today: ${activeSiteUrl}\n📞 Helpline / WhatsApp: 0757588395\nTogether We Grow! 🎓`;
    }

    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Promotional caption copied to clipboard!');
    setTimeout(() => setCopied(false), 2500);
  };

  const modalContent = (
    <div className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-hidden">
      <div className="relative bg-white rounded-2xl shadow-2xl max-w-6xl w-full h-[92vh] flex flex-col lg:flex-row overflow-hidden">

        {/* Left: Poster Preview Area with Auto-Fit */}
        <div
          ref={containerRef}
          className="flex-1 bg-gray-950 overflow-y-auto overflow-x-hidden flex flex-col items-center justify-start p-2 sm:p-4 min-h-0 w-full"
        >

          {/* Zoom & View Scale Floating Toolbar */}
          <div className="sticky top-0 z-30 mb-3 bg-gray-900/95 backdrop-blur-md border border-gray-800 rounded-full px-3 py-1 flex items-center gap-2 text-xs text-gray-300 shadow-xl shrink-0">
            <span className="text-[11px] font-bold text-gray-400">Scale:</span>
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(0.3, Number((z - 0.08).toFixed(2))))}
              className="w-6 h-6 flex items-center justify-center bg-gray-800 hover:bg-gray-700 text-white rounded-full font-bold cursor-pointer transition-colors"
              title="Zoom out"
            >
              -
            </button>
            <span className="text-xs font-mono font-bold text-amber-400 w-11 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(1.4, Number((z + 0.08).toFixed(2))))}
              className="w-6 h-6 flex items-center justify-center bg-gray-800 hover:bg-gray-700 text-white rounded-full font-bold cursor-pointer transition-colors"
              title="Zoom in"
            >
              +
            </button>
            <div className="w-[1px] h-3.5 bg-gray-700 mx-1" />
            <button
              type="button"
              onClick={autoFitZoom}
              className="px-2.5 py-0.5 bg-blue-600 hover:bg-blue-500 text-white rounded-full font-semibold text-[11px] cursor-pointer transition-colors"
            >
              Fit Screen
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2.5 py-0.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-full font-semibold text-[11px] cursor-pointer transition-colors"
            >
              100%
            </button>
          </div>

          {/* Scaled Poster Layout Box: Exactly matches visual footprint to prevent false overflow & scroll cutoff */}
          <div
            style={{
              width: `${(layoutMode === 'landscape' ? 960 : 460) * zoom}px`,
              height: `${posterHeight * zoom}px`,
              maxWidth: '100%',
              position: 'relative',
              flexShrink: 0,
              margin: '0 auto',
              transition: 'width 0.15s ease-out, height 0.15s ease-out'
            }}
          >
            {/* Scaled Inner Box */}
            <div
              style={{
                width: layoutMode === 'landscape' ? '960px' : '460px',
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                position: 'absolute',
                top: 0,
                left: 0,
                transition: 'transform 0.15s ease-out'
              }}
            >
              {/* POSTER CANVAS */}
              <div
                ref={posterRef}
                style={{
                  width: '100%',
                  backgroundColor: '#ffffff',
                  color: '#1e293b',
                  borderRadius: '16px',
                  boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.65)',
                  position: 'relative',
                  overflow: 'hidden',
                  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                  userSelect: 'none'
                }}
              >
                {/* 1. TOP BRAND HEADER */}
                <div
                  style={{
                    padding: layoutMode === 'portrait' ? '12px 16px' : '10px 18px 8px 18px',
                    display: 'flex',
                    flexDirection: layoutMode === 'portrait' ? 'column' : 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: layoutMode === 'portrait' ? '8px' : '12px',
                    borderBottom: '1.5px solid #f1f5f9',
                    textAlign: layoutMode === 'portrait' ? 'center' : 'left'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', justifyContent: 'center' }}>
                    <img
                      src={BRAND_LOGO}
                      alt="Comrades360"
                      style={{ height: layoutMode === 'portrait' ? '34px' : '38px', objectFit: 'contain' }}
                    />
                  </div>

                  <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <span
                      style={{
                        fontFamily: "'Caveat', 'Segoe Print', 'Comic Sans MS', cursive",
                        fontSize: layoutMode === 'portrait' ? '15px' : '16px',
                        color: isMealPackage ? '#ea580c' : '#0369a1',
                        fontWeight: 'bold',
                        lineHeight: '1.2'
                      }}
                    >
                      {isMealPackage ? 'Tasty Meals. Right on Time!' : 'Everything You Need, In One Place!'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px', flexWrap: 'wrap', justifyContent: 'center' }}>
                      <div style={{ backgroundColor: '#0f172a', color: '#ffffff', fontWeight: '900', fontSize: '10px', padding: '1px 6px', borderRadius: '5px', letterSpacing: '0.5px' }}>
                        OFFICIAL
                      </div>
                      <div style={{ backgroundColor: isMealPackage ? '#ea580c' : '#2563eb', color: '#ffffff', fontWeight: '900', fontSize: '11px', padding: '1px 8px', borderRadius: '5px', textTransform: 'uppercase' }}>
                        {pkg.name}
                      </div>
                      <div style={{ backgroundColor: '#facc15', color: '#0f172a', fontWeight: '900', fontSize: '9px', padding: '1px 6px', borderRadius: '5px', textTransform: 'uppercase' }}>
                        {isMealPackage ? 'MEAL PLAN PERKS' : `${pkgType.toUpperCase()} PACKAGE`}
                      </div>
                    </div>
                  </div>

                  {layoutMode === 'landscape' && (
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                        {isMealPackage ? 'Fresh Campus Meals' : 'Campus Marketplace'}
                      </p>
                      <p style={{ fontSize: '10px', color: '#64748b', margin: '1px 0 0 0', fontWeight: '500' }}>
                        {isMealPackage ? 'Daily Delivery • Student Friendly' : 'One Platform. Endless Possibilities.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* 2. HERO HIGHLIGHT BAR */}
                <div
                  style={{
                    margin: '8px 16px 8px 16px',
                    padding: '8px 14px',
                    backgroundColor: isMealPackage ? '#fff7ed' : '#f0f9ff',
                    borderRadius: '12px',
                    border: isMealPackage ? '1.5px solid #ffedd5' : '1.5px solid #e0f2fe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px'
                  }}
                >
                  <div>
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: '800',
                        color: isMealPackage ? '#c2410c' : '#0369a1',
                        textTransform: 'uppercase',
                        letterSpacing: '1px'
                      }}
                    >
                      {isMealPackage ? '⭐ EXCLUSIVE MEAL SUBSCRIPTION PACKAGE' : '⭐ EXCLUSIVE BENEFIT PACKAGE'}
                    </span>
                    <h1 style={{ fontSize: '18px', fontWeight: '900', color: '#0f172a', margin: '1px 0 0 0', letterSpacing: '-0.5px' }}>
                      {pkg.name}
                    </h1>
                    {pkg.description && (
                      <p style={{ fontSize: '11px', color: '#475569', margin: '1px 0 0 0', fontWeight: '500' }}>
                        {pkg.description}
                      </p>
                    )}
                  </div>

                  {/* Highlights pills */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        padding: '4px 8px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <span style={{ fontSize: '13px' }}>⚡</span>
                      <div>
                        <p style={{ fontSize: '10px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                          {benefits.length} Core Benefits
                        </p>
                        <p style={{ fontSize: '8px', color: '#64748b', margin: 0 }}>Active for subscribers</p>
                      </div>
                    </div>

                    {displayPlans.length > 0 && (
                      <div
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <span style={{ fontSize: '13px' }}>🍽️</span>
                        <div>
                          <p style={{ fontSize: '10px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                            {displayPlans.length} Meal Plans
                          </p>
                          <p style={{ fontSize: '8px', color: '#64748b', margin: 0 }}>Live & Subscribable</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. THREE MEAL-SPECIFIC COLUMNS (100% MEAL PLAN FOCUSED) */}
                {isMealPackage ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: layoutMode === 'landscape' ? 'repeat(3, 1fr)' : '1fr',
                      gap: '10px',
                      padding: '2px 16px 8px 16px'
                    }}
                  >
                    {/* COLUMN 1: DISCOUNTS & WALLET CASHBACK */}
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '16px',
                        border: '2px solid #ea580c',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        boxShadow: '0 4px 12px rgba(234, 88, 12, 0.08)'
                      }}
                    >
                      <div style={{ backgroundColor: '#ea580c', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '30px', height: '30px', borderRadius: '50%', border: '2px solid #ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#c2410c', fontSize: '15px' }}>
                          💰
                        </div>
                        <div>
                          <h2 style={{ fontSize: '14px', fontWeight: '900', color: '#ffffff', margin: 0, letterSpacing: '0.5px' }}>
                            CASHBACK & SAVINGS
                          </h2>
                          <p style={{ fontSize: '9.5px', color: '#ffedd5', margin: 0, fontWeight: '600' }}>
                            Save Money on Every Meal
                          </p>
                        </div>
                      </div>

                      <div style={{ padding: '10px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                        <p style={{ fontSize: '10.5px', color: '#334155', margin: '0 0 8px 0', lineHeight: '1.35' }}>
                          Smart subscriber discounts and automatic wallet refunds tailored for campus student budgets.
                        </p>

                        <div style={{ backgroundColor: '#ea580c', color: '#ffffff', fontSize: '9.5px', fontWeight: '800', padding: '1px 7px', borderRadius: '999px', alignSelf: 'flex-start', marginBottom: '6px' }}>
                          Package Perks:
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '9.5px', color: '#1e293b', marginBottom: '8px' }}>
                          {col1Benefits.length > 0 ? (
                            col1Benefits.map((b, i) => (
                              <div key={`col1-${i}`} style={{ display: 'flex', alignItems: 'flex-start', gap: '5px' }}>
                                <span style={{ color: '#ea580c', fontWeight: 'bold' }}>✓</span>
                                <div>
                                  <span style={{ fontWeight: '700' }}>{b.feature?.name || b.featureName || b.featureCode}: </span>
                                  <span style={{ color: '#c2410c', fontWeight: '800' }}>{formatBenefitValue(b)}</span>
                                </div>
                              </div>
                            ))
                          ) : (
                            <>
                              <div><span style={{ color: '#ea580c', fontWeight: 'bold' }}>✓</span> Automatic Instant Wallet Cashback</div>
                              <div><span style={{ color: '#ea580c', fontWeight: 'bold' }}>✓</span> Flat Discount on Scheduled Orders</div>
                            </>
                          )}
                          <div><span style={{ color: '#ea580c', fontWeight: 'bold' }}>✓</span> 100% Refund for unfulfilled meals</div>
                          <div><span style={{ color: '#ea580c', fontWeight: 'bold' }}>✓</span> Zero hidden fees — predictable weekly budget</div>
                        </div>

                        <div style={{ marginTop: 'auto', padding: '5px 8px', backgroundColor: '#fff7ed', borderRadius: '7px', border: '1px solid #fed7aa', textAlign: 'center' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: '800', color: '#c2410c' }}>
                            💡 Direct Wallet Credit on every scheduled meal
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* COLUMN 2: FRESH MENU & SCHEDULE (DYNAMIC FROM DATABASE) */}
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '16px',
                        border: '2px solid #16a34a',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        boxShadow: '0 4px 12px rgba(22, 163, 74, 0.08)'
                      }}
                    >
                      <div style={{ backgroundColor: '#16a34a', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '30px', height: '30px', borderRadius: '50%', border: '2px solid #ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#15803d', fontSize: '15px' }}>
                          🍲
                        </div>
                        <div>
                          <h2 style={{ fontSize: '14px', fontWeight: '900', color: '#ffffff', margin: 0, letterSpacing: '0.5px' }}>
                            DAILY CAMPUS MEALS
                          </h2>
                          <p style={{ fontSize: '9.5px', color: '#dcfce7', margin: 0, fontWeight: '600' }}>
                            Fresh, Generous & On Time
                          </p>
                        </div>
                      </div>

                      <div style={{ padding: '10px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                        <p style={{ fontSize: '10.5px', color: '#334155', margin: '0 0 8px 0', lineHeight: '1.35' }}>
                          Freshly prepared meals delivered across your scheduled breakfast, lunch, or dinner timetable.
                        </p>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <div style={{ backgroundColor: '#16a34a', color: '#ffffff', fontSize: '9.5px', fontWeight: '800', padding: '1px 7px', borderRadius: '999px', alignSelf: 'flex-start' }}>
                            Campus Menu ({displayMenuItems.length}):
                          </div>
                          {loadingMenu && (
                            <span style={{ fontSize: '8.5px', color: '#16a34a', fontWeight: 'bold' }}>Loading...</span>
                          )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '3px 6px', fontSize: '9.5px', color: '#1e293b', marginBottom: '6px' }}>
                          {displayMenuItems.slice(0, 6).map((item, idx) => (
                            <div key={item.id || idx} style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                              <span style={{ color: '#16a34a', fontWeight: 'bold', flexShrink: 0 }}>✓</span>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: '600' }} title={item.name}>
                                {item.name}
                              </span>
                            </div>
                          ))}
                        </div>

                        {displayMenuItems.length > 6 && (
                          <div style={{ fontSize: '8.5px', fontWeight: '700', color: '#15803d', marginBottom: '6px', textAlign: 'center', backgroundColor: '#f0fdf4', padding: '1.5px 5px', borderRadius: '4px' }}>
                            + {displayMenuItems.length - 6} more dishes on your daily rotation
                          </div>
                        )}

                        {/* Food Photo Showcase */}
                        <div style={{ marginTop: 'auto', borderRadius: '9px', overflow: 'hidden', border: '1px solid #e2e8f0', position: 'relative' }}>
                          <img
                            src={featuredFood.image || FOOD_IMAGE}
                            alt={featuredFood.name || "Delicious Campus Meal"}
                            style={{ width: '100%', height: '92px', objectFit: 'cover', display: 'block' }}
                            crossOrigin="anonymous"
                            onError={(e) => {
                              e.currentTarget.src = FOOD_IMAGE;
                            }}
                          />
                          {featuredFood.name && (
                            <div
                              style={{
                                position: 'absolute',
                                bottom: 0,
                                left: 0,
                                right: 0,
                                backgroundColor: 'rgba(15, 23, 42, 0.78)',
                                color: '#ffffff',
                                padding: '2.5px 7px',
                                fontSize: '8.5px',
                                fontWeight: '700',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                🍽️ {featuredFood.name}
                              </span>
                              <span style={{ color: '#facc15', fontSize: '7.5px', flexShrink: 0, fontWeight: '800' }}>Fresh Campus Prep</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* COLUMN 3: PRIORITY DELIVERY & VIP CARE */}
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '16px',
                        border: '2px solid #0284c7',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        boxShadow: '0 4px 12px rgba(2, 132, 199, 0.08)'
                      }}
                    >
                      <div style={{ backgroundColor: '#0284c7', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '30px', height: '30px', borderRadius: '50%', border: '2px solid #ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0369a1', fontSize: '15px' }}>
                          🚚
                        </div>
                        <div>
                          <h2 style={{ fontSize: '14px', fontWeight: '900', color: '#ffffff', margin: 0, letterSpacing: '0.5px' }}>
                            DOORSTEP DELIVERY & VIP
                          </h2>
                          <p style={{ fontSize: '9.5px', color: '#e0f2fe', margin: 0, fontWeight: '600' }}>
                            To Your Dorm & 1h Hotline
                          </p>
                        </div>
                      </div>

                      <div style={{ padding: '10px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                        <p style={{ fontSize: '10.5px', color: '#334155', margin: '0 0 8px 0', lineHeight: '1.35' }}>
                          Priority rider dispatch directly to your hostel with dedicated WhatsApp & call support.
                        </p>

                        <div style={{ backgroundColor: '#0284c7', color: '#ffffff', fontSize: '9.5px', fontWeight: '800', padding: '1px 7px', borderRadius: '999px', alignSelf: 'flex-start', marginBottom: '6px' }}>
                          Subscriber Privileges:
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '9.5px', color: '#1e293b', marginBottom: '8px' }}>
                          {col3Benefits.length > 0 ? (
                            col3Benefits.map((b, i) => (
                              <div key={`col3-${i}`} style={{ display: 'flex', alignItems: 'flex-start', gap: '5px' }}>
                                <span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span>
                                <div>
                                  <span style={{ fontWeight: '700' }}>{b.feature?.name || b.featureName || b.featureCode}: </span>
                                  <span style={{ color: '#0369a1', fontWeight: '800' }}>{formatBenefitValue(b)}</span>
                                </div>
                              </div>
                            ))
                          ) : (
                            <>
                              <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Priority Support (Dedicated VIP hotline)</div>
                              <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Reduced Delivery Fee on orders</div>
                            </>
                          )}
                          {/* Any remaining unassigned benefits displayed dynamically */}
                          {remainingBenefits.map((b, i) => (
                            <div key={`rem-${i}`} style={{ display: 'flex', alignItems: 'flex-start', gap: '5px' }}>
                              <span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span>
                              <div>
                                <span style={{ fontWeight: '700' }}>{b.feature?.name || b.featureName || b.featureCode}: </span>
                                <span style={{ color: '#0369a1', fontWeight: '800' }}>{formatBenefitValue(b)}</span>
                              </div>
                            </div>
                          ))}
                          <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Fast doorstep delivery to your hostel room</div>
                          <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Flexible pause or meal skip via one click</div>
                          <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Real-time SMS & WhatsApp delivery tracking</div>
                        </div>

                        <div style={{ marginTop: 'auto', padding: '5px 8px', backgroundColor: '#f0f9ff', borderRadius: '7px', border: '1px solid #bae6fd', textAlign: 'center' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: '800', color: '#0369a1' }}>
                            📞 Dedicated VIP Hotline: 0757588395
                          </span>
                        </div>
                      </div>
                    </div>

                  </div>
                ) : (
                  /* NON-MEAL (SELLER / SERVICE) TAILORED COLUMNS */
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: layoutMode === 'landscape' ? 'repeat(3, 1fr)' : '1fr',
                      gap: '14px',
                      padding: '4px 18px 12px 18px'
                    }}
                  >
                    <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '2px solid #16a34a', padding: '14px', display: 'flex', flexDirection: 'column' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#16a34a', margin: '0 0 6px 0' }}>
                        {isSellerPackage ? 'STOREFRONT PERKS' : 'SERVICE PRIVILEGES'}
                      </h3>
                      <p style={{ fontSize: '11px', color: '#475569', margin: '0 0 10px 0' }}>
                        Maximize your reach and student engagement with premier platform placement.
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '10px', color: '#1e293b', marginTop: 'auto' }}>
                        {benefits.slice(0, 3).map((b, i) => (
                          <div key={i} style={{ display: 'flex', gap: '6px' }}>
                            <span style={{ color: '#16a34a', fontWeight: 'bold' }}>✓</span>
                            <span>{b.feature?.name || b.featureName || b.featureCode} ({formatBenefitValue(b)})</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '2px solid #ea580c', padding: '14px', display: 'flex', flexDirection: 'column' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#ea580c', margin: '0 0 6px 0' }}>
                        {isSellerPackage ? 'REDUCED COMMISSIONS' : 'EARNINGS & ESCROW'}
                      </h3>
                      <p style={{ fontSize: '11px', color: '#475569', margin: '0 0 10px 0' }}>
                        Keep more profits with lower fees and automated M-Pesa payouts.
                      </p>
                      <div style={{ marginTop: 'auto', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
                        <img src={isSellerPackage ? PRODUCTS_IMAGE : SERVICES_IMAGE} alt="Showcase" style={{ width: '100%', height: '110px', objectFit: 'cover', display: 'block' }} />
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '2px solid #0284c7', padding: '14px', display: 'flex', flexDirection: 'column' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#0284c7', margin: '0 0 6px 0' }}>
                        PRIORITY ACCOUNT CARE
                      </h3>
                      <p style={{ fontSize: '11px', color: '#475569', margin: '0 0 10px 0' }}>
                        Dedicated support channel with guaranteed SLA response times.
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '10px', color: '#1e293b', marginTop: 'auto' }}>
                        <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Direct WhatsApp Support hotline</div>
                        <div><span style={{ color: '#0284c7', fontWeight: 'bold' }}>✓</span> Fast dispute resolution</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. REAL AVAILABLE PLANS STRIP (LIVE DATA FROM DATABASE) */}
                {displayPlans.length > 0 && (
                  <div
                    style={{
                      margin: '0 16px 8px 16px',
                      padding: '6px 12px',
                      backgroundColor: '#f8fafc',
                      borderRadius: '10px',
                      border: '1.5px solid #e2e8f0'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap', gap: '4px' }}>
                      <span style={{ fontSize: '10px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        🍽️ AVAILABLE ON THESE SUBSCRIBED MEAL PLANS ({displayPlans.length}):
                      </span>
                      <span style={{ fontSize: '9px', color: '#64748b', fontWeight: '600' }}>
                        Select any plan on Comrades360 to activate these perks
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {displayPlans.map((p, idx) => (
                        <div
                          key={idx}
                          style={{
                            backgroundColor: '#ffffff',
                            border: '1.5px solid #cbd5e1',
                            borderRadius: '6px',
                            padding: '3px 8px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                          }}
                        >
                          <span style={{ fontSize: '12px' }}>🍲</span>
                          <div>
                            <p style={{ fontSize: '10px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                              {p.name}
                            </p>
                            <p style={{ fontSize: '9px', fontWeight: '700', color: '#ea580c', margin: 0 }}>
                              {p.price ? `KES ${Math.round(p.price)}` : 'Custom Price'} {!p.billingCycle || p.billingCycle === 'one_time' ? '• One-Time' : `• ${p.billingCycle}`}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. DARK NAVY BRAND TRUST FOOTER */}
                <div
                  style={{
                    backgroundColor: '#0a192f',
                    color: '#ffffff',
                    padding: '10px 16px',
                    display: 'flex',
                    flexDirection: layoutMode === 'portrait' ? 'column' : 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: layoutMode === 'portrait' ? 'repeat(2, 1fr)' : 'repeat(4, auto)',
                      gap: '12px 16px',
                      width: layoutMode === 'portrait' ? '100%' : 'auto'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🎓</span>
                      <div>
                        <p style={{ fontSize: '11px', fontWeight: '800', margin: 0, color: '#ffffff' }}>Students for Students</p>
                        <p style={{ fontSize: '9px', color: '#94a3b8', margin: 0 }}>Built for your campus budget.</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🛡️</span>
                      <div>
                        <p style={{ fontSize: '11px', fontWeight: '800', margin: 0, color: '#ffffff' }}>Safe & Secure</p>
                        <p style={{ fontSize: '9px', color: '#94a3b8', margin: 0 }}>100% Refundable balance.</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🚚</span>
                      <div>
                        <p style={{ fontSize: '11px', fontWeight: '800', margin: 0, color: '#ffffff' }}>Doorstep Delivery</p>
                        <p style={{ fontSize: '9px', color: '#94a3b8', margin: 0 }}>Right to your hostel or room.</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>⭐</span>
                      <div>
                        <p style={{ fontSize: '11px', fontWeight: '800', margin: 0, color: '#ffffff' }}>Verified Kitchens</p>
                        <p style={{ fontSize: '9px', color: '#94a3b8', margin: 0 }}>Quality & hygiene guaranteed.</p>
                      </div>
                    </div>
                  </div>

                  {/* Action Button & URL Pill */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      width: layoutMode === 'portrait' ? '100%' : 'auto',
                      justifyContent: layoutMode === 'portrait' ? 'center' : 'flex-end',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ textAlign: 'center' }}>
                      <div
                        style={{
                          backgroundColor: '#facc15',
                          color: '#0f172a',
                          fontSize: '12px',
                          fontWeight: '900',
                          padding: '4px 14px',
                          borderRadius: '8px',
                          boxShadow: '0 2px 8px rgba(250, 204, 21, 0.4)',
                          marginBottom: '3px'
                        }}
                      >
                        Subscribe Today!
                      </div>
                      <span
                        style={{
                          fontFamily: "'Caveat', cursive",
                          fontSize: '11px',
                          color: '#94a3b8'
                        }}
                      >
                        Together We Grow ✨
                      </span>
                    </div>

                    <div
                      style={{
                        backgroundColor: '#0f172a',
                        border: '1.5px solid #ffffff',
                        borderRadius: '999px',
                        padding: '6px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: '#ffffff',
                        fontWeight: '800',
                        fontSize: '12px'
                      }}
                    >
                      <span>🌐</span>
                      <span>www.{(typeof window !== 'undefined' && window.location.hostname && !window.location.hostname.includes('localhost')) ? window.location.hostname.replace(/^www\./, '') : 'comrades360.co.ke'}</span>
                      <span style={{ fontSize: '10px' }}>👆</span>
                    </div>
                  </div>
                </div>

                {/* 6. SIGNATURE BOTTOM GRADIENT STRIP */}
                <div
                  style={{
                    height: '24px',
                    background: 'linear-gradient(90deg, #16a34a 0%, #facc15 50%, #ea580c 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: '9px',
                    fontWeight: '900',
                    letterSpacing: '1px',
                    textTransform: 'uppercase'
                  }}
                >
                  {isMealPackage
                    ? 'MEAL SUBSCRIPTIONS • FRESH CAMPUS FOOD | COMRADES360 — POWERING STUDENT SUCCESS'
                    : 'COMRADES360 — POWERING STUDENT SUCCESS'}
                </div>

              </div>
            </div>
          </div>
        </div>

        {/* Right: Controls & Options */}
        <div className="w-full lg:w-72 bg-white p-5 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-gray-200 shrink-0">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="font-extrabold text-gray-900 text-base">Package Poster</h3>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Layout Toggle */}
            <div className="mt-5">
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('landscape');
                    setTimeout(autoFitZoom, 50);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${layoutMode === 'landscape'
                    ? 'border-blue-600 ring-2 ring-blue-500/20 text-blue-900 bg-blue-50'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span>Flyer / Wide</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('portrait');
                    setTimeout(autoFitZoom, 50);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${layoutMode === 'portrait'
                    ? 'border-blue-600 ring-2 ring-blue-500/20 text-blue-900 bg-blue-50'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Story / Vertical</span>
                </button>
              </div>
            </div>

            {/* Poster Context Info */}
            <div className="mt-5 p-3.5 bg-orange-50/60 rounded-xl border border-orange-100 text-xs text-gray-600 space-y-1.5">
              <p className="font-bold text-orange-950 flex items-center gap-1.5">
                <span>{isMealPackage ? '🍽️' : '⭐'}</span> Tailored for {pkg.name}
              </p>
              {isMealPackage ? (
                <p className="text-[11px] leading-relaxed text-orange-900/80">
                  100% focused on <strong>Meal Subscriptions</strong>. Powered dynamically by real menu items ({displayMenuItems.length} dishes), {benefits.length} active perks, and {displayPlans.length} subscribable plans.
                </p>
              ) : (
                <p className="text-[11px] leading-relaxed text-orange-900/80">
                  Tailored for <strong>{pkgType.toUpperCase()}</strong> packages. Powered dynamically by active platform privileges and real subscriber benefits.
                </p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-6 space-y-2.5">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white font-bold text-sm rounded-xl transition-all shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Rendering Image...' : 'Download Poster (PNG)'}</span>
            </button>

            <button
              onClick={handleCopyShareText}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-gray-600" />}
              <span>{copied ? 'Copied!' : 'Copy WhatsApp / Social Text'}</span>
            </button>

            {onExportJson && (
              <button
                onClick={() => onExportJson(pkg)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-gray-500 hover:text-gray-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>Export JSON Data</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
