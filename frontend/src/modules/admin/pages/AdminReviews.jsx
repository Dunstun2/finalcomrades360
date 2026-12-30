import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Check,
  Clock,
  ExternalLink,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Utensils
} from 'lucide-react';
import { reviewService } from '@/modules/services/services/reviewService';
import { Button } from '@/shared/components/button';
import { Input } from '@/shared/components/input';
import { useToast } from '@/shared/components/use-toast';

const normalizeReview = (review, type) => {
  const isProduct = type === 'product';
  const target = isProduct
    ? (review.product || review.Product)
    : (review.FastFood || review.fastFood);
  const author = review.user || review.User;

  return {
    id: review.id,
    key: `${type}-${review.id}`,
    itemType: type,
    itemId: isProduct ? review.productId : review.fastFoodId,
    itemName: review.itemName || target?.name || (isProduct ? `Product #${review.productId}` : `FastFood #${review.fastFoodId}`),
    userName: review.userName || author?.name || author?.username || 'Customer',
    userEmail: review.userEmail || author?.email || '',
    rating: Number(review.rating || 0),
    comment: review.comment || review.reviewText || '',
    status: review.status || 'pending',
    createdAt: review.createdAt
  };
};

export default function AdminReviews() {
  const { toast } = useToast();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'product' | 'fastfood'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [searchTerm, setSearchTerm] = useState('');

  const fetchAllReviews = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, foodRes] = await Promise.allSettled([
        reviewService.getAllProductReviews(),
        reviewService.getAllReviews()
      ]);

      const combined = [];
      if (prodRes.status === 'fulfilled' && prodRes.value?.success && Array.isArray(prodRes.value.data)) {
        combined.push(...prodRes.value.data.map((r) => normalizeReview(r, 'product')));
      }
      if (foodRes.status === 'fulfilled' && foodRes.value?.success && Array.isArray(foodRes.value.data)) {
        combined.push(...foodRes.value.data.map((r) => normalizeReview(r, 'fastfood')));
      }

      combined.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setReviews(combined);
    } catch (err) {
      toast({
        title: 'Error Loading Reviews',
        description: err?.message || 'Failed to load reviews.',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAllReviews();
  }, [fetchAllReviews]);

  const handleAction = async (review, action) => {
    setBusyKey(review.key);
    try {
      const isProduct = review.itemType === 'product';
      if (action === 'delete') {
        if (!window.confirm('Permanently delete this review?')) {
          setBusyKey(null);
          return;
        }
        if (isProduct) await reviewService.deleteProductReview(review.id);
        else await reviewService.deleteReview(review.id);
        toast({ title: 'Review Deleted', description: 'The review was permanently removed and item rating updated.' });
      } else {
        if (isProduct) await reviewService.updateProductReviewStatus(review.id, action);
        else await reviewService.updateReviewStatus(review.id, action);
        toast({ title: 'Status Updated', description: `Review marked as ${action} and item rating recalculated.` });
      }
      await fetchAllReviews();
    } catch (err) {
      toast({
        title: 'Action Failed',
        description: err?.message || err?.response?.data?.message || 'Could not update review.',
        variant: 'destructive'
      });
    } finally {
      setBusyKey(null);
    }
  };

  const counts = useMemo(() => {
    return reviews.reduce(
      (acc, r) => {
        acc.total += 1;
        if (r.status === 'pending') acc.pending += 1;
        else if (r.status === 'approved') acc.approved += 1;
        else if (r.status === 'rejected') acc.rejected += 1;
        if (r.itemType === 'product') acc.product += 1;
        else acc.fastfood += 1;
        return acc;
      },
      { total: 0, pending: 0, approved: 0, rejected: 0, product: 0, fastfood: 0 }
    );
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return reviews.filter((r) => {
      if (typeFilter !== 'all' && r.itemType !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!query) return true;
      return (
        String(r.itemName || '').toLowerCase().includes(query) ||
        String(r.userName || '').toLowerCase().includes(query) ||
        String(r.userEmail || '').toLowerCase().includes(query) ||
        String(r.comment || '').toLowerCase().includes(query)
      );
    });
  }, [reviews, typeFilter, statusFilter, searchTerm]);

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 uppercase tracking-tight">Reviews &amp; Ratings Moderation</h1>
          <p className="text-sm text-gray-500 mt-1">
            Approve, reject, or remove customer reviews for products and fast food items. Approving updates public ratings automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/dashboard/services/reviews"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700"
          >
            Service Reviews <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Button variant="outline" size="sm" onClick={fetchAllReviews} disabled={loading} className="rounded-xl">
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className={`p-4 rounded-2xl border text-left transition-all ${statusFilter === 'pending' ? 'bg-amber-50 border-amber-300 shadow-sm' : 'bg-white border-gray-100 hover:border-amber-200'}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-amber-700">Pending</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-gray-900 mt-1">{counts.pending}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('approved')}
          className={`p-4 rounded-2xl border text-left transition-all ${statusFilter === 'approved' ? 'bg-emerald-50 border-emerald-300 shadow-sm' : 'bg-white border-gray-100 hover:border-emerald-200'}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-emerald-700">Approved</span>
            <Check className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-gray-900 mt-1">{counts.approved}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('rejected')}
          className={`p-4 rounded-2xl border text-left transition-all ${statusFilter === 'rejected' ? 'bg-red-50 border-red-300 shadow-sm' : 'bg-white border-gray-100 hover:border-red-200'}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-red-700">Rejected</span>
            <Ban className="h-4 w-4 text-red-500" />
          </div>
          <p className="text-2xl font-black text-gray-900 mt-1">{counts.rejected}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`p-4 rounded-2xl border text-left transition-all ${statusFilter === 'all' ? 'bg-blue-50 border-blue-300 shadow-sm' : 'bg-white border-gray-100 hover:border-blue-200'}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-blue-700">Total Reviews</span>
            <Star className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-2xl font-black text-gray-900 mt-1">{counts.total}</p>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All Types (${counts.total})` },
            { id: 'product', label: `Products (${counts.product})`, icon: Package },
            { id: 'fastfood', label: `Fast Food (${counts.fastfood})`, icon: Utensils }
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${typeFilter === tab.id
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                {tab.label}
              </button>
            );
          })}

          <div className="h-6 w-px bg-gray-200 mx-1 hidden sm:block" />

          {['all', 'pending', 'approved', 'rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all ${statusFilter === st
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-orange-50 text-orange-700 hover:bg-orange-100'
                }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search item, customer, or text..."
            className="pl-9 rounded-xl"
          />
        </div>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">
          <div className="w-8 h-8 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin mx-auto mb-3" />
          Loading customer reviews...
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
          <MessageSquare className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-gray-900">No Matching Reviews</h3>
          <p className="text-sm text-gray-500 mt-1">
            Try changing the status filter or wait for customers to rate delivered orders.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((review) => {
            const isProduct = review.itemType === 'product';
            const isBusy = busyKey === review.key;
            const detailPath = isProduct ? `/product/${review.itemId}` : `/fastfood/${review.itemId}`;

            return (
              <div key={review.key} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${isProduct ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-orange-50 text-orange-700 border border-orange-200'}`}>
                        {isProduct ? <Package className="h-3 w-3" /> : <Utensils className="h-3 w-3" />}
                        {isProduct ? 'Product' : 'Fast Food'}
                      </span>

                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${review.status === 'approved'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : review.status === 'rejected'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                        {review.status}
                      </span>

                      <div className="flex items-center gap-0.5 text-amber-400 ml-1">
                        {[...Array(5)].map((_, idx) => (
                          <Star key={idx} className={`h-3.5 w-3.5 ${idx < review.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`} />
                        ))}
                        <span className="ml-1 text-xs font-black text-gray-700">{review.rating}/5</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link
                        to={detailPath}
                        target="_blank"
                        className="text-sm font-black text-gray-900 hover:text-orange-600 inline-flex items-center gap-1"
                      >
                        {review.itemName}
                        <ExternalLink className="h-3 w-3 opacity-60" />
                      </Link>
                      <span className="text-xs text-gray-400">•</span>
                      <span className="text-xs font-semibold text-gray-700">{review.userName}</span>
                      {review.userEmail && <span className="text-xs text-gray-400">({review.userEmail})</span>}
                      <span className="text-xs text-gray-400">•</span>
                      <span className="text-xs text-gray-400">
                        {review.createdAt ? new Date(review.createdAt).toLocaleString() : '—'}
                      </span>
                    </div>

                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 text-sm text-gray-700 italic">
                      "{review.comment || 'Rated without written comment.'}"
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {review.status !== 'approved' && (
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleAction(review, 'approved')}
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <Check className="h-3.5 w-3.5 mr-1" /> Approve
                      </Button>
                    )}
                    {review.status !== 'rejected' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleAction(review, 'rejected')}
                        className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50"
                      >
                        <Ban className="h-3.5 w-3.5 mr-1" /> Reject
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleAction(review, 'delete')}
                      className="h-8 text-xs text-gray-500 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
