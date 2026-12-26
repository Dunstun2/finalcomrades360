import React, { useState, useEffect } from 'react';
import { 
  Utensils, 
  CheckCircle, 
  Package, 
  Clock, 
  Bell, 
  Eye, 
  Loader2, 
  Check, 
  X,
  AlertCircle,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';

const WorkerDashboard = () => {
  const [assignments, setAssignments] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedFastFood, setSelectedFastFood] = useState(null);
  const [loading, setLoading] = useState(true);
  const [orderLoading, setOrderLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(0); // 0: Pending, 1: Accepted, 2: Packed, 3: All
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [togglingFoodId, setTogglingFoodId] = useState(null);

  useEffect(() => {
    fetchDashboard();
  }, []);

  useEffect(() => {
    if (selectedFastFood) {
      fetchOrders(selectedFastFood.fastFoodId);
    }
  }, [selectedFastFood, activeTab]);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const response = await api.get('/fast-food/worker/dashboard');
      if (response.data?.success) {
        const data = response.data.data || [];
        setAssignments(data);
        if (data.length > 0 && !selectedFastFood) {
          setSelectedFastFood(data[0]);
        } else if (data.length > 0 && selectedFastFood) {
          const updated = data.find(d => d.fastFoodId === selectedFastFood.fastFoodId);
          if (updated) setSelectedFastFood(updated);
        }
      }
    } catch (error) {
      console.error('Error fetching worker dashboard:', error);
      toast.error('Failed to load assigned kitchen meals');
    } finally {
      setLoading(false);
    }
  };

  const fetchOrders = async (fastFoodId) => {
    try {
      setOrderLoading(true);
      const statusMap = ['pending', 'accepted', 'packed', ''];
      const status = statusMap[activeTab];
      
      const params = { fastFoodId };
      if (status) params.status = status;

      const response = await api.get('/fast-food/worker/orders', { params });
      
      if (response.data?.success) {
        setOrders(response.data.data || []);
      }
    } catch (error) {
      console.error('Error fetching worker orders:', error);
      toast.error('Failed to load orders');
    } finally {
      setOrderLoading(false);
    }
  };

  const handleAcceptOrder = async (orderItemId) => {
    try {
      const response = await api.post(`/fast-food/worker/orders/${orderItemId}/accept`);
      if (response.data?.success) {
        toast.success('Order accepted! Please begin preparing.');
        if (selectedFastFood) fetchOrders(selectedFastFood.fastFoodId);
      }
    } catch (error) {
      console.error('Error accepting order:', error);
      toast.error(error.response?.data?.message || 'Failed to accept order');
    }
  };

  const handleMarkPacked = async (orderItemId) => {
    try {
      const response = await api.post(`/fast-food/worker/orders/${orderItemId}/packed`);
      if (response.data?.success) {
        toast.success('Order marked as packed & ready for delivery pickup!');
        if (selectedFastFood) fetchOrders(selectedFastFood.fastFoodId);
      }
    } catch (error) {
      console.error('Error marking packed:', error);
      toast.error(error.response?.data?.message || 'Failed to mark as packed');
    }
  };

  const handleToggleAvailability = async (fastFoodId, currentStatus) => {
    try {
      setTogglingFoodId(fastFoodId);
      const newStatus = !currentStatus;
      const response = await api.patch(`/fast-food/worker/${fastFoodId}/availability`, {
        isAvailable: newStatus
      });
      if (response.data?.success) {
        toast.success(`Item status set to ${newStatus ? 'AVAILABLE / READY' : 'UNAVAILABLE / SOLD OUT'}`);
        await fetchDashboard();
      }
    } catch (error) {
      console.error('Error toggling availability:', error);
      toast.error(error.response?.data?.message || 'Failed to update meal availability');
    } finally {
      setTogglingFoodId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
        <p className="mt-4 text-sm font-medium text-gray-500">Loading your kitchen dashboard...</p>
      </div>
    );
  }

  if (assignments.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 text-center space-y-3">
          <Utensils className="w-12 h-12 text-amber-600 mx-auto" />
          <h2 className="text-xl font-bold text-amber-950">No FastFood Items Assigned</h2>
          <p className="text-sm text-amber-800 max-w-md mx-auto">
            You do not currently have any fastfood meals assigned to your account. Please ask the kitchen owner or vendor to assign your meals.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">👨‍🍳</span>
            <span>Kitchen Worker Dashboard</span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage your assigned fastfood items, toggle meal readiness/availability, accept incoming orders, and mark them packed for delivery.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
            {assignments.length} Assigned Meal{assignments.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Assigned Food Items List / Selector */}
      <div>
        <h2 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-3">
          Your Assigned FastFood Meals (Click to view orders)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {assignments.map((assignment) => {
            const food = assignment.fastFood || {};
            const isSelected = selectedFastFood?.fastFoodId === assignment.fastFoodId;
            const isAvailable = Boolean(food.isAvailable);
            const isToggling = togglingFoodId === food.id;

            return (
              <div
                key={assignment.id}
                onClick={() => setSelectedFastFood(assignment)}
                className={`relative bg-white rounded-2xl p-4 cursor-pointer transition-all border-2 ${
                  isSelected
                    ? 'border-emerald-600 shadow-md ring-2 ring-emerald-100'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <img
                    src={food.mainImage || '/placeholder-food.jpg'}
                    alt={food.name}
                    className="w-16 h-16 rounded-xl object-cover bg-gray-100 shrink-0 border border-gray-100"
                    onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300'; }}
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 text-sm truncate">{food.name}</h3>
                    <p className="text-xs font-bold text-emerald-700 mt-0.5">
                      KES {Number(food.price || 0).toLocaleString()}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        food.preparationType === 'ready_to_order'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-purple-100 text-purple-800'
                      }`}>
                        {food.preparationType === 'ready_to_order' ? '⚡ Ready to Order' : '🍳 Prepare on Order'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Availability Toggle */}
                <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-600">Meal Availability:</span>
                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleAvailability(food.id, isAvailable);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition shadow-2xs ${
                      isAvailable
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {isToggling ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isAvailable ? (
                      <ToggleRight className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <ToggleLeft className="w-4 h-4 text-gray-400" />
                    )}
                    <span>{isAvailable ? 'Ready / Available' : 'Unavailable (Off)'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Orders Section for Currently Selected Item */}
      {selectedFastFood && (
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Utensils className="w-5 h-5 text-emerald-600" />
                <span>Orders for: {selectedFastFood.fastFood?.name}</span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Review and update preparation workflow for this specific meal item.
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
              {['Pending', 'Accepted / Prep', 'Packed', 'All'].map((tab, idx) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(idx)}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    activeTab === idx
                      ? 'bg-white text-gray-900 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {orderLoading ? (
            <div className="flex justify-center items-center py-12">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
              <span className="ml-3 text-xs text-gray-500 font-medium">Loading orders...</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center py-12 px-4 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <Package className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-gray-700">No Orders in this category</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                New customer orders placed for this meal will appear here immediately.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((item) => {
                const order = item.order || {};
                const user = order.user || {};
                const status = item.orderItemStatus || 'pending';

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-gray-200 bg-white hover:border-gray-300 transition shadow-2xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-gray-900">
                            #{order.orderNumber || item.orderId}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            status === 'pending'
                              ? 'bg-amber-100 text-amber-900'
                              : status === 'accepted' || status === 'preparing'
                              ? 'bg-blue-100 text-blue-900'
                              : status === 'packed'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(item.createdAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-extrabold text-gray-900">
                          {item.quantity} × KES {Number(item.price || 0).toLocaleString()}
                        </span>
                        <p className="text-xs font-bold text-emerald-700">
                          Total: KES {Number((item.price || 0) * (item.quantity || 1)).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-lg space-y-1">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Customer:</span>
                        <span className="font-semibold text-gray-900">{user.name || order.customerName || 'Customer'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Phone:</span>
                        <span className="font-mono font-semibold text-gray-900">{order.customerPhone || user.phone || 'N/A'}</span>
                      </div>
                      {order.deliveryAddress && (
                        <div className="flex justify-between">
                          <span className="text-gray-500">Handover Location:</span>
                          <span className="font-medium text-gray-900 truncate max-w-[200px]">{order.deliveryAddress}</span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                      {status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleAcceptOrder(item.id)}
                          className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept Order</span>
                        </button>
                      )}

                      {(status === 'accepted' || status === 'preparing') && (
                        <button
                          type="button"
                          onClick={() => handleMarkPacked(item.id)}
                          className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>Mark as Packed (Ready)</span>
                        </button>
                      )}

                      {status === 'packed' && (
                        <div className="flex-1 py-1.5 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold text-center border border-emerald-200">
                          ✅ Packed & Ready for Pickup
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(item);
                          setDetailsDialogOpen(true);
                        }}
                        className="px-3 py-2 border border-gray-200 text-gray-700 rounded-lg text-xs font-bold hover:bg-gray-50 transition"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Details Modal */}
      {detailsDialogOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-md p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-bold text-gray-900 text-base">
                Order #{selectedOrder.order?.orderNumber || selectedOrder.orderId} Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailsDialogOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-gray-700">
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Item:</span>
                <span className="font-bold text-gray-900">{selectedOrder.fastFood?.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Quantity:</span>
                <span className="font-bold text-gray-900">{selectedOrder.quantity}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Total Price:</span>
                <span className="font-bold text-emerald-700">
                  KES {Number((selectedOrder.price || 0) * (selectedOrder.quantity || 1)).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Customer Name:</span>
                <span className="font-semibold text-gray-900">
                  {selectedOrder.order?.user?.name || selectedOrder.order?.customerName || 'Guest'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Customer Phone:</span>
                <span className="font-mono font-bold text-gray-900">
                  {selectedOrder.order?.customerPhone || selectedOrder.order?.user?.phone || 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Delivery Address:</span>
                <span className="font-medium text-gray-900 text-right max-w-[220px]">
                  {selectedOrder.order?.deliveryAddress || 'Campus Pickup'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-50">
                <span className="text-gray-500">Ordered At:</span>
                <span className="font-medium text-gray-900">
                  {new Date(selectedOrder.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailsDialogOpen(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-200 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkerDashboard;
