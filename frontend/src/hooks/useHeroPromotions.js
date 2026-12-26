import { useState, useEffect } from 'react';
import api from '@/shared/services/api';

const HERO_PROMO_CACHE_TTL_MS = 30 * 1000;
const heroPromoMemoryCache = new Map();

/**
 * Shared hook to fetch active hero promotions for a specific page/location.
 * Supports locations: 'homepage', 'products', 'services', 'fastfood', etc.
 * Handles both `{ items: [] }` and bare array response shapes.
 */
const useHeroPromotions = (location = '', { skip = false } = {}) => {
    const cacheKey = location || 'all';
    const [heroPromotions, setHeroPromotions] = useState(() => {
        if (skip) return [];
        const cached = heroPromoMemoryCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < HERO_PROMO_CACHE_TTL_MS) {
            return cached.items;
        }
        return [];
    });
    const [loading, setLoading] = useState(() => {
        if (skip) return false;
        const cached = heroPromoMemoryCache.get(cacheKey);
        return !(cached && Date.now() - cached.ts < HERO_PROMO_CACHE_TTL_MS);
    });

    useEffect(() => {
        if (skip) {
            setLoading(false);
            return;
        }

        const cached = heroPromoMemoryCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < HERO_PROMO_CACHE_TTL_MS) {
            setHeroPromotions(cached.items);
            setLoading(false);
            return;
        }

        let cancelled = false;
        const load = async () => {
            try {
                const params = location ? { location } : {};
                const res = await api.get('/hero-promotions/active', { params });
                if (cancelled) return;
                let items = [];
                if (Array.isArray(res.data)) {
                    items = res.data;
                } else if (Array.isArray(res.data?.items)) {
                    items = res.data.items;
                } else if (Array.isArray(res.data?.promotions)) {
                    items = res.data.promotions;
                }

                // Keep promotions that have either products, fast foods, a custom image, a video, or are system/default banners
                const validItems = items.filter(p =>
                    (Array.isArray(p.products) && p.products.length > 0) ||
                    (Array.isArray(p.fastfoods) && p.fastfoods.length > 0) ||
                    Boolean(p.customImageUrl) ||
                    Boolean(p.videoUrl) ||
                    Boolean(p.isSystem) ||
                    Boolean(p.isDefault) ||
                    Boolean(p.title)
                );

                heroPromoMemoryCache.set(cacheKey, { items: validItems, ts: Date.now() });
                setHeroPromotions(validItems);
            } catch (err) {
                // Silently fail – page will show its static fallback banner
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [location, skip, cacheKey]);

    return { heroPromotions, loading };
};

export default useHeroPromotions;
