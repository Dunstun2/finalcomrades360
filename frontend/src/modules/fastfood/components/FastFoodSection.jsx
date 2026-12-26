import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import FastFoodCard from '@/modules/fastfood/components/FastFoodCard';
import { FaHamburger, FaChevronDown, FaCheck } from 'react-icons/fa';
import { useCategories } from '@/contexts/CategoriesContext';
import api from '@/shared/services/api';
import { isFastFoodOpen } from '@/utils/availabilityUtils';
import useRealtimeSync from '@/hooks/useRealtimeSync';

const READY_PREP_TYPES = new Set(['ready', 'ready_to_order', 'ready_food']);

const getColsForWidth = (width) => {
    if (width >= 1280) return 6; // xl
    if (width >= 1024) return 5; // lg
    if (width >= 768) return 4;  // md
    if (width >= 640) return 3;  // sm
    return 2; // mobile
};

const isReadyMatch = (item) => {
    const raw = String(item?.preparationType || '').toLowerCase().trim();
    if (READY_PREP_TYPES.has(raw)) return true;
    if (raw === 'both' || raw === 'flexible') return true;
    return Number(item?.readyQuantity || 0) > 0;
};

const isMadeToOrderMatch = (item) => {
    const raw = String(item?.preparationType || '').toLowerCase().trim();
    return !READY_PREP_TYPES.has(raw);
};

const dedupeById = (items) => {
    const seen = new Set();
    const out = [];
    for (const item of items) {
        const key = String(item?.id);
        if (!item || seen.has(key)) continue;
        seen.add(key);
        out.push(item);
    }
    return out;
};

const createEmptySubsection = (loading = false) => ({
    items: [],
    page: 1,
    total: 0,
    hasMore: false,
    loading,
    loadingMore: false
});

export default function FastFoodSection({ initialData = null, initialReadyData = null, initialOrderData = null, initialTotal = 0, initialCounts = null }) {
    const navigate = useNavigate();
    const { categories } = useCategories();
    const isMarketingMode = localStorage.getItem('marketing_mode') === 'true';

    const [cols, setCols] = useState(() =>
        typeof window !== 'undefined' ? getColsForWidth(window.innerWidth) : 6
    );
    const twoRowsLimit = cols * 2;

    const [readyState, setReadyState] = useState(() => createEmptySubsection(!(initialReadyData?.length || initialData?.length)));
    const [orderState, setOrderState] = useState(() => createEmptySubsection(!(initialOrderData?.length || initialData?.length)));
    const [counts, setCounts] = useState(
        initialCounts || {
            total: initialTotal || (initialData?.length || 0),
            ready: null,
            madeToOrder: null
        }
    );
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
    const [prepFilter, setPrepFilter] = useState('all'); // 'all', 'ready', 'made_to_order'
    const [currentTime, setCurrentTime] = useState(new Date());

    const hasSeededFromInitialRef = useRef(false);
    const prevColsRef = useRef(cols);
    const requestSeqRef = useRef(0);
    const stateRef = useRef({ ready: readyState, order: orderState });

    useEffect(() => {
        stateRef.current = { ready: readyState, order: orderState };
    }, [readyState, orderState]);

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    // Keep columns synced with viewport width so each subsection always fills 2 full rows
    useEffect(() => {
        let resizeTimer;
        const handleResize = () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                const nextCols = getColsForWidth(window.innerWidth);
                setCols((prev) => (prev === nextCols ? prev : nextCols));
            }, 120);
        };
        window.addEventListener('resize', handleResize);
        return () => {
            clearTimeout(resizeTimer);
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    useEffect(() => {
        if (initialCounts && typeof initialCounts.total === 'number') {
            setCounts((prev) => (prev.ready === null || prev.madeToOrder === null ? initialCounts : prev));
        }
    }, [initialCounts]);

    // Seed initial preview immediately from Home batch data so there's zero flash or duplicate fetch on mount
    useEffect(() => {
        const hasDedicatedBatch = Array.isArray(initialReadyData) || Array.isArray(initialOrderData);
        const hasFallbackBatch = Array.isArray(initialData) && initialData.length > 0;
        if (selectedCategory === 'all' && !hasSeededFromInitialRef.current && (hasDedicatedBatch || hasFallbackBatch)) {
            hasSeededFromInitialRef.current = true;
            const sortByOpen = (list) =>
                [...list].sort((a, b) => {
                    const aOpen = isFastFoodOpen(a, currentTime);
                    const bOpen = isFastFoodOpen(b, currentTime);
                    if (aOpen && !bOpen) return -1;
                    if (!aOpen && bOpen) return 1;
                    return 0;
                });

            const rawReady = Array.isArray(initialReadyData) ? initialReadyData : (initialData || []).filter(isReadyMatch);
            const rawOrder = Array.isArray(initialOrderData) ? initialOrderData : (initialData || []).filter(isMadeToOrderMatch);

            const previewReady = sortByOpen(rawReady).slice(0, twoRowsLimit);
            const previewOrder = sortByOpen(rawOrder).slice(0, twoRowsLimit);

            setReadyState((prev) =>
                prev.items.length === 0
                    ? {
                          ...prev,
                          items: previewReady,
                          total: initialCounts?.ready ?? previewReady.length,
                          hasMore: (initialCounts?.ready ?? previewReady.length) > previewReady.length,
                          loading: false
                      }
                    : prev
            );

            setOrderState((prev) =>
                prev.items.length === 0
                    ? {
                          ...prev,
                          items: previewOrder,
                          total: initialCounts?.madeToOrder ?? previewOrder.length,
                          hasMore: (initialCounts?.madeToOrder ?? previewOrder.length) > previewOrder.length,
                          loading: false
                      }
                    : prev
            );
        }
    }, [initialData, initialReadyData, initialOrderData, initialCounts, selectedCategory, twoRowsLimit, currentTime]);

    // Fetch a single subsection ('ready' | 'made_to_order') independently
    const fetchSubsection = useCallback(
        async (prepType, { pageNum = 1, offset = undefined, append = false, category = selectedCategory, limit = twoRowsLimit, seq = requestSeqRef.current } = {}) => {
            const setTargetState = prepType === 'ready' ? setReadyState : setOrderState;

            setTargetState((prev) => ({
                ...prev,
                loading: !append && prev.items.length === 0,
                loadingMore: append
            }));

            try {
                const params = new URLSearchParams({
                    preparationType: prepType,
                    limit: String(limit),
                    page: String(pageNum),
                    view: 'public',
                    browseAll: 'true'
                });
                if (typeof offset === 'number') {
                    params.append('offset', String(offset));
                }

                if (category !== 'all') {
                    params.append('category', category);
                }
                if (isMarketingMode) {
                    params.append('marketing', 'true');
                }

                const response = await api.get(`/fastfood?${params.toString()}`);
                if (seq !== requestSeqRef.current) return; // stale response from earlier category/filter

                if (response.data?.success) {
                    let fetchedItems = Array.isArray(response.data.data) ? response.data.data : [];
                    if (isMarketingMode) {
                        fetchedItems = fetchedItems.filter((item) => parseFloat(item.marketingCommission || 0) > 1);
                    }

                    const sectionTotal =
                        typeof response.data.totalCount === 'number'
                            ? response.data.totalCount
                            : fetchedItems.length;

                    if (response.data.counts) {
                        setCounts(response.data.counts);
                    }

                    const effectiveStart = typeof offset === 'number' ? offset : (pageNum - 1) * limit;
                    setTargetState((prev) => {
                        const nextItems = append ? dedupeById([...prev.items, ...fetchedItems]) : fetchedItems;
                        const hasMore =
                            fetchedItems.length > 0 &&
                            nextItems.length < sectionTotal &&
                            effectiveStart + fetchedItems.length < sectionTotal;

                        return {
                            items: nextItems,
                            page: pageNum,
                            total: sectionTotal,
                            hasMore,
                            loading: false,
                            loadingMore: false
                        };
                    });
                } else {
                    setTargetState((prev) => ({ ...prev, loading: false, loadingMore: false }));
                }
            } catch (error) {
                if (seq !== requestSeqRef.current) return;
                console.error(`Failed to fetch ${prepType} fast food items:`, error);
                setTargetState((prev) => ({ ...prev, loading: false, loadingMore: false }));
            }
        },
        [selectedCategory, twoRowsLimit, isMarketingMode]
    );

    const fetchBothSubsections = useCallback(
        (category = selectedCategory, limit = twoRowsLimit, { silent = false } = {}) => {
            const seq = ++requestSeqRef.current;
            if (!silent) {
                setReadyState(createEmptySubsection(true));
                setOrderState(createEmptySubsection(true));
            }
            Promise.all([
                fetchSubsection('ready', { pageNum: 1, append: false, category, limit, seq }),
                fetchSubsection('made_to_order', { pageNum: 1, append: false, category, limit, seq })
            ]);
        },
        [fetchSubsection, selectedCategory, twoRowsLimit]
    );

    // Fetch exact 2 rows for both subsections when category changes (skip redundant mount fetch if batch already hydrated both subsections)
    useEffect(() => {
        const hasDedicatedBatch = Array.isArray(initialReadyData) || Array.isArray(initialOrderData);
        if (selectedCategory === 'all' && hasDedicatedBatch && !isMarketingMode) {
            return;
        }
        fetchBothSubsections(selectedCategory, twoRowsLimit, {
            silent: selectedCategory === 'all' && (stateRef.current.ready.items.length > 0 || stateRef.current.order.items.length > 0)
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCategory]);

    // When screen breakpoint changes and a subsection grows to need more cards for 2 full rows, top up page 1
    useEffect(() => {
        if (prevColsRef.current === cols) return;
        prevColsRef.current = cols;

        const targetLimit = cols * 2;
        const seq = requestSeqRef.current;
        const { ready, order } = stateRef.current;

        if (ready.page === 1 && ready.items.length < targetLimit && ready.hasMore && !ready.loadingMore) {
            fetchSubsection('ready', { pageNum: 1, append: false, category: selectedCategory, limit: targetLimit, seq });
        }
        if (order.page === 1 && order.items.length < targetLimit && order.hasMore && !order.loadingMore) {
            fetchSubsection('made_to_order', { pageNum: 1, append: false, category: selectedCategory, limit: targetLimit, seq });
        }
    }, [cols, fetchSubsection, selectedCategory]);

    // Refresh fast food subsections in real time on updates (e.g., preparationType changes)
    useRealtimeSync(['fastfood', 'fast-food'], () => {
        const { ready, order } = stateRef.current;
        const seq = ++requestSeqRef.current;
        const readyLimit = ready.page > 1 ? Math.max(twoRowsLimit, ready.page * twoRowsLimit) : twoRowsLimit;
        const orderLimit = order.page > 1 ? Math.max(twoRowsLimit, order.page * twoRowsLimit) : twoRowsLimit;
        fetchSubsection('ready', { pageNum: 1, append: false, category: selectedCategory, limit: readyLimit, seq });
        fetchSubsection('made_to_order', { pageNum: 1, append: false, category: selectedCategory, limit: orderLimit, seq });
    });

    const handleLoadMore = (prepType) => {
        const state = prepType === 'ready' ? readyState : orderState;
        if (state.loading || state.loadingMore || !state.hasMore) return;
        fetchSubsection(prepType, {
            pageNum: state.page + 1,
            offset: state.items.length,
            append: true,
            category: selectedCategory,
            limit: twoRowsLimit,
            seq: requestSeqRef.current
        });
    };

    // Get subcategories specifically for 'Food & Drinks' / 'Fast Food'
    const getFoodSubcategories = () => {
        const foodCategories = categories.filter(
            (cat) => String(cat.taxonomyType) === 'fast_food' || cat.name === 'Food & Drinks' || cat.name === 'Fast Food'
        );
        const allSubs = [];
        const seenNames = new Set();
        foodCategories.forEach((cat) => {
            const subs = cat.Subcategory || cat.subcategories || [];
            subs.forEach((s) => {
                if (s && !seenNames.has(s.name)) {
                    seenNames.add(s.name);
                    allSubs.push(s);
                }
            });
        });
        return allSubs;
    };

    const foodSubcategories = getFoodSubcategories();

    const isInitialLoading =
        readyState.loading &&
        orderState.loading &&
        readyState.items.length === 0 &&
        orderState.items.length === 0;

    if (isInitialLoading) {
        return (
            <div className="w-full py-12 px-0 md:px-4">
                <div className="h-8 w-48 bg-gray-200 rounded mb-8 animate-pulse"></div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                    {Array.from({ length: twoRowsLimit }).map((_, i) => (
                        <div key={i} className="h-64 bg-gray-100 rounded-lg animate-pulse"></div>
                    ))}
                </div>
            </div>
        );
    }

    const totalMeals = counts?.total ?? (readyState.total + orderState.total);
    const readyCountLabel = counts?.ready ?? readyState.total;
    const orderCountLabel = counts?.madeToOrder ?? orderState.total;

    if (
        !readyState.loading &&
        !orderState.loading &&
        readyState.items.length === 0 &&
        orderState.items.length === 0 &&
        selectedCategory === 'all' &&
        !isMarketingMode
    ) {
        return null;
    }

    const renderSubsectionCard = (prepType) => {
        const isReady = prepType === 'ready';
        const state = isReady ? readyState : orderState;
        const remaining = Math.max(0, state.total - state.items.length);
        const badgeCount = isReady ? readyCountLabel : orderCountLabel;
        const skeletonCount = Math.min(Math.max(remaining, cols), twoRowsLimit);

        if (state.loading && state.items.length === 0) {
            return (
                <div
                    className={`${
                        isReady
                            ? 'bg-emerald-50/40 border-emerald-100/60'
                            : 'bg-orange-50/40 border-orange-100/60'
                    } rounded-2xl p-3 sm:p-4 border`}
                >
                    <div className="h-6 w-48 bg-gray-200 rounded mb-4 animate-pulse"></div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                        {Array.from({ length: twoRowsLimit }).map((_, i) => (
                            <div key={`${prepType}-init-skeleton-${i}`} className="h-64 bg-gray-100 rounded-lg animate-pulse"></div>
                        ))}
                    </div>
                </div>
            );
        }

        if (state.items.length === 0) {
            return null;
        }

        return (
            <div
                className={`${
                    isReady
                        ? 'bg-emerald-50/40 border-emerald-100/60'
                        : 'bg-orange-50/40 border-orange-100/60'
                } rounded-2xl p-3 sm:p-4 border`}
            >
                <div className="flex items-center justify-between mb-3 px-1">
                    <div className="flex items-center gap-2">
                        <span className="text-xl">{isReady ? '⚡' : '👨‍🍳'}</span>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-base sm:text-lg font-bold text-gray-900">
                                    {isReady ? 'Ready to Eat' : 'Prepared on Order'}
                                </h3>
                                <span
                                    className={`text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
                                        isReady
                                            ? 'text-emerald-700 bg-emerald-100 border-emerald-200'
                                            : 'text-orange-700 bg-orange-100 border-orange-200'
                                    }`}
                                >
                                    {isReady ? `ready now (${badgeCount})` : `fresh kitchen (${badgeCount})`}
                                </span>
                            </div>
                            <p className="text-[11px] text-gray-500">
                                {isReady
                                    ? 'Pre-cooked and packaged meals ready for instant pickup or delivery'
                                    : 'Prepared fresh once you order with estimated cooking time'}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                    {state.items.map((item) => (
                        <FastFoodCard
                            key={`${prepType}-${item.id}`}
                            item={item}
                            navigate={navigate}
                            className="w-full"
                            preparationChoice={prepType}
                        />
                    ))}
                    {state.loadingMore &&
                        Array.from({ length: skeletonCount }).map((_, i) => (
                            <div
                                key={`${prepType}-more-skeleton-${i}`}
                                className="h-64 bg-gray-100 rounded-lg animate-pulse"
                            ></div>
                        ))}
                </div>

                <div className="flex flex-nowrap items-center justify-center gap-2 sm:gap-3 mt-5">
                    {state.hasMore && (
                        <button
                            type="button"
                            onClick={() => handleLoadMore(prepType)}
                            disabled={state.loadingMore}
                            className={`px-4 py-2 sm:px-7 sm:py-2.5 text-white rounded-xl font-bold transition-all shadow-md flex items-center gap-1.5 sm:gap-2 active:scale-95 group text-xs sm:text-sm whitespace-nowrap disabled:opacity-70 disabled:cursor-not-allowed ${
                                isReady
                                    ? 'bg-emerald-600 hover:bg-emerald-700 hover:shadow-emerald-200'
                                    : 'bg-orange-600 hover:bg-orange-700 hover:shadow-orange-200'
                            }`}
                        >
                            {state.loadingMore ? (
                                <span>Loading...</span>
                            ) : (
                                <>
                                    <span className="sm:hidden">Load More</span>
                                    <span className="hidden sm:inline">
                                        {isReady
                                            ? `Load More Ready to Eat${remaining > 0 ? ` (${remaining} left)` : ''}`
                                            : `Load More Prepared on Order${remaining > 0 ? ` (${remaining} left)` : ''}`}
                                    </span>
                                    <svg
                                        className="h-4 w-4 transition-transform group-hover:translate-y-0.5 shrink-0"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                    </svg>
                                </>
                            )}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => navigate('/fastfood')}
                        className="px-4 py-2 sm:px-7 sm:py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md hover:shadow-blue-200 flex items-center gap-1.5 sm:gap-2 active:scale-95 group text-xs sm:text-sm whitespace-nowrap"
                    >
                        <span>View All</span>
                        <svg
                            className="h-4 w-4 transition-transform group-hover:translate-x-0.5 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                    </button>
                </div>
            </div>
        );
    };

    const showReady = prepFilter === 'all' || prepFilter === 'ready';
    const showOrder = prepFilter === 'all' || prepFilter === 'made_to_order';
    const readySection = showReady ? renderSubsectionCard('ready') : null;
    const orderSection = showOrder ? renderSubsectionCard('made_to_order') : null;
    const hasVisibleSubsection = Boolean(readySection || orderSection);

    return (
        <section className="w-full py-4 px-0 md:px-4 bg-orange-50/50 rounded-3xl my-2 overflow-hidden">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h2 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-2">
                        <span className="text-orange-600">
                            <FaHamburger size={28} />
                        </span>
                        Special Dishes
                    </h2>
                </div>
                <button
                    onClick={() => navigate('/fastfood')}
                    className="text-orange-600 hover:text-orange-800 font-semibold flex items-center gap-1 group"
                >
                    View all
                    <svg className="h-4 w-4 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                </button>
            </div>

            {/* Mobile Category Dropdown Menu (< md) */}
            <div className="relative md:hidden mb-4">
                <button
                    type="button"
                    onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-white border border-gray-200 rounded-xl shadow-sm text-sm font-bold text-gray-800 transition-all hover:border-orange-300 active:scale-[0.99]"
                >
                    <div className="flex items-center gap-2.5 truncate">
                        <span className="text-base">
                            {selectedCategory === 'all'
                                ? '🍽️'
                                : foodSubcategories.find((s) => s.name === selectedCategory)?.emoji || '🍔'}
                        </span>
                        <span className="truncate">
                            {selectedCategory === 'all' ? 'All Cravings' : selectedCategory}
                        </span>
                    </div>
                    <FaChevronDown className={`text-gray-400 text-xs transition-transform duration-200 shrink-0 ml-2 ${isCategoryDropdownOpen ? 'rotate-180 text-orange-600' : ''}`} />
                </button>

                {isCategoryDropdownOpen && (
                    <>
                        <div
                            className="fixed inset-0 z-40"
                            onClick={() => setIsCategoryDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 max-h-72 overflow-y-auto divide-y divide-gray-50 animate-in fade-in slide-in-from-top-2 duration-150">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedCategory('all');
                                    setIsCategoryDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold transition-colors ${
                                    selectedCategory === 'all'
                                        ? 'bg-orange-50 text-orange-600'
                                        : 'text-gray-700 hover:bg-gray-50'
                                }`}
                            >
                                <span className="flex items-center gap-2">
                                    <span>🍽️</span>
                                    <span>All Cravings</span>
                                </span>
                                {selectedCategory === 'all' && <FaCheck className="text-orange-600 text-xs" />}
                            </button>
                            {foodSubcategories.map((subcategory) => (
                                <button
                                    key={subcategory.id}
                                    type="button"
                                    onClick={() => {
                                        setSelectedCategory(subcategory.name);
                                        setIsCategoryDropdownOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold transition-colors ${
                                        selectedCategory === subcategory.name
                                            ? 'bg-orange-50 text-orange-600'
                                            : 'text-gray-700 hover:bg-gray-50'
                                    }`}
                                >
                                    <span className="flex items-center gap-2">
                                        {subcategory.emoji && <span>{subcategory.emoji}</span>}
                                        <span>{subcategory.name}</span>
                                    </span>
                                    {selectedCategory === subcategory.name && <FaCheck className="text-orange-600 text-xs" />}
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Desktop Navigation Category Bar (>= md) */}
            <div className="hidden md:block bg-white border rounded-lg shadow-sm mb-6 relative group overflow-hidden">
                <div className="px-4 py-4">
                    <div className="relative">
                        <div className="flex space-x-3 overflow-x-auto pb-2 scroll-smooth">
                            <button
                                onClick={() => setSelectedCategory('all')}
                                className={`flex-shrink-0 px-4 py-2 rounded-lg border font-medium transition-colors whitespace-nowrap ${
                                    selectedCategory === 'all'
                                        ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                                        : 'bg-white text-gray-700 border-gray-300 hover:border-orange-300 hover:text-orange-600'
                                }`}
                            >
                                All Cravings
                            </button>
                            {foodSubcategories.map((subcategory) => (
                                <button
                                    key={subcategory.id}
                                    onClick={() => setSelectedCategory(subcategory.name)}
                                    className={`flex-shrink-0 px-4 py-2 rounded-lg border font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                                        selectedCategory === subcategory.name
                                            ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                                            : 'bg-white text-gray-700 border-gray-300 hover:border-orange-300 hover:text-orange-600'
                                    }`}
                                >
                                    {subcategory.emoji && <span>{subcategory.emoji}</span>}
                                    {subcategory.name}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Preparation Mode Filter Pills */}
            <div className="w-full grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 mb-3">
                {/* All Meals - visible on desktop, hidden on small screens so full words fit */}
                <button
                    type="button"
                    onClick={() => setPrepFilter('all')}
                    className={`hidden sm:flex w-full py-2 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-sm items-center justify-center text-center ${
                        prepFilter === 'all'
                            ? 'bg-gray-900 text-white shadow-md'
                            : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                    }`}
                >
                    <span>All Meals ({totalMeals})</span>
                </button>

                {/* Ready to Eat - Full words */}
                <button
                    type="button"
                    onClick={() => setPrepFilter(prepFilter === 'ready' ? 'all' : 'ready')}
                    className={`w-full py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1 text-center ${
                        prepFilter === 'ready'
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-200'
                            : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200/80'
                    }`}
                    title={prepFilter === 'ready' ? 'Click to show all meals' : 'Filter by Ready to Eat'}
                >
                    <span className="shrink-0 text-xs sm:text-sm">⚡</span>
                    <span className="whitespace-nowrap">Ready to Eat ({readyCountLabel})</span>
                </button>

                {/* Prepared on Order - Full words */}
                <button
                    type="button"
                    onClick={() => setPrepFilter(prepFilter === 'made_to_order' ? 'all' : 'made_to_order')}
                    className={`w-full py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1 text-center ${
                        prepFilter === 'made_to_order'
                            ? 'bg-orange-600 text-white shadow-md shadow-orange-200'
                            : 'bg-orange-50 text-orange-800 hover:bg-orange-100 border border-orange-200/80'
                    }`}
                    title={prepFilter === 'made_to_order' ? 'Click to show all meals' : 'Filter by Prepared on Order'}
                >
                    <span className="shrink-0 text-xs sm:text-sm">👨‍🍳</span>
                    <span className="whitespace-nowrap">Prepared on Order ({orderCountLabel})</span>
                </button>
            </div>

            {/* Mobile Reset chip when a specific filter is active */}
            {prepFilter !== 'all' && (
                <div className="flex sm:hidden justify-center -mt-1 mb-3">
                    <button
                        type="button"
                        onClick={() => setPrepFilter('all')}
                        className="text-[11px] font-bold text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-100 px-3 py-1 rounded-full flex items-center gap-1 transition-all shadow-sm border border-gray-200"
                    >
                        <span>✕ Show all meals ({totalMeals})</span>
                    </button>
                </div>
            )}

            <div className="transition-opacity duration-300">
                {hasVisibleSubsection ? (
                    <div className="space-y-8">
                        {readySection}
                        {orderSection}
                    </div>
                ) : (
                    <div className="text-center py-10 text-gray-500 bg-white rounded-xl shadow-sm border border-gray-100 italic">
                        <p>No items found matching this filter.</p>
                    </div>
                )}
            </div>
        </section>
    );
}
