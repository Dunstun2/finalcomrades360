import React, { useState, useEffect, useRef, useCallback } from 'react'
import { FaBox, FaTruck, FaClock, FaCalendarAlt, FaUser, FaTimes, FaComments, FaUtensils, FaCog, FaSearch, FaDownload, FaSync } from 'react-icons/fa'
import api from '@/shared/services/api'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'react-toastify'
import DeliveryAssignmentModal from '@/modules/delivery/components/DeliveryAssignmentModal'
import DeliveryChat from '@/modules/delivery/components/DeliveryChat'
import LogisticsDestination from '@/modules/delivery/components/LogisticsDestination'
import DispatchDetailsModal from '@/shared/components/DispatchDetailsModal'
import HandoverCodeWidget from '@/shared/components/HandoverCodeWidget'
import { getSocket } from '@/shared/services/socket'
import { buildOrderLifecycleSteps } from '@/utils/orderLifecycle'
import { resolveImageUrl, FALLBACK_IMAGE } from '@/utils/imageUtils'

export default function SuperAdminOrders() {
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [selectedOrder, setSelectedOrder] = useState(null)
    const [showConfirmModal, setShowConfirmModal] = useState(false)
    const [showMessageModal, setShowMessageModal] = useState(false)
    const [showDispatchModal, setShowDispatchModal] = useState(false)
    const [message, setMessage] = useState('')
    const [communicationLog, setCommunicationLog] = useState([])
    const [showDetailsModal, setShowDetailsModal] = useState(false)
    const [shippingType, setShippingType] = useState('shipped_from_seller')
    const [warehouses, setWarehouses] = useState([])
    const [pickupStations, setPickupStations] = useState([])
    const [selectedWarehouseId, setSelectedWarehouseId] = useState('')
    const [selectedPickupStationId, setSelectedPickupStationId] = useState('')
    const [destinationType, setDestinationType] = useState('warehouse')
    const [submissionDeadline, setSubmissionDeadline] = useState(null)
    const [processingOrderId, setProcessingOrderId] = useState(null)
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false)
    const [orderToAssign, setOrderToAssign] = useState(null)
    const [activeChat, setActiveChat] = useState(null)
    const [activeTab, setActiveTab] = useState('pending')
    const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1, tabCounts: {} })
    const [currentPage, setCurrentPage] = useState(1)
    const [searchQuery, setSearchQuery] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [itemTypeFilter, setItemTypeFilter] = useState('all')
    const [expandedOrderId, setExpandedOrderId] = useState(null)
    const [showSettingsModal, setShowSettingsModal] = useState(false)
    const [sellerSettings, setSellerSettings] = useState({
        autoConfirmFastFood: false,
        autoConfirmProducts: false,
        defaultProductShippingType: 'collected_from_seller'
    })
    const [isSavingSettings, setIsSavingSettings] = useState(false)
    const [selectedOrderIds, setSelectedOrderIds] = useState([])
    const { user } = useAuth()
    const selectedOrderRef = useRef(null)
    const pageSize = 15

    const isFastFoodOnlyOrder = (order) => {
        const items = Array.isArray(order?.OrderItems) ? order.OrderItems : []
        if (!items.length) return false
        const hasFastFood = items.some((item) => !!item?.FastFood || String(item?.itemType || '').toLowerCase() === 'fastfood')
        const hasNonFastFood = items.some((item) => {
            if (item?.Product) return true
            const itemType = String(item?.itemType || '').toLowerCase()
            return itemType && itemType !== 'fastfood'
        })
        return hasFastFood && !hasNonFastFood
    }

    const getItemUnitBasePrice = (item) => Number(
        item?.sellerUnitBasePrice ??
        ((item?.basePrice !== null && item?.basePrice !== undefined && Number(item.basePrice) > 0)
            ? item.basePrice
            : (item?.Product?.basePrice || item?.FastFood?.basePrice || item?.price || 0))
    )

    const isConfirmableOrder = (o) =>
        ['order_placed', 'super_admin_confirmed'].includes(o?.status) && !o?.sellerConfirmed

    const PENDING_STATUSES = [
        'order_placed', 'paid', 'super_admin_confirmed', 'seller_confirmed',
        'en_route_to_warehouse', 'at_warehouse', 'en_route_to_pick_station',
        'at_pick_station', 'awaiting_delivery_assignment', 'ready_for_pickup',
        'in_transit', 'processing'
    ]
    const DELIVERED_STATUSES = ['delivered']
    const FINALIZED_STATUSES = ['completed', 'failed', 'cancelled']

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery.trim())
            setCurrentPage(1)
        }, 300)
        return () => clearTimeout(timer)
    }, [searchQuery])

    useEffect(() => {
        selectedOrderRef.current = selectedOrder
    }, [selectedOrder])

    const loadOrders = useCallback(async (showLoading = true) => {
        try {
            if (showLoading) setLoading(true)

            const params = new URLSearchParams()
            params.set('page', String(currentPage))
            params.set('pageSize', String(pageSize))
            params.set('tab', activeTab)

            if (activeTab === 'pending') params.set('status', PENDING_STATUSES.join(','))
            else if (activeTab === 'completed') params.set('status', DELIVERED_STATUSES.join(','))
            else if (activeTab === 'finalized') params.set('status', FINALIZED_STATUSES.join(','))

            if (debouncedSearch) params.set('q', debouncedSearch)
            if (itemTypeFilter !== 'all') params.set('itemType', itemTypeFilter)

            const res = await api.get(`/orders/super-admin-products?${params.toString()}`)
            const dataObj = res.data
            setRows(dataObj.data || [])
            setMeta(dataObj.meta || { total: 0, page: 1, totalPages: 1, tabCounts: {} })
            setSelectedOrderIds([])
        } catch (e) {
            console.error('Failed to load admin product orders:', e)
            if (showLoading) {
                toast.error(e.response?.data?.error || 'Failed to load orders')
            }
        } finally {
            if (showLoading) setLoading(false)
        }
    }, [activeTab, currentPage, debouncedSearch, itemTypeFilter])

    useEffect(() => {
        loadOrders(true)
    }, [loadOrders])

    useEffect(() => {
        let alive = true
        const loadMeta = async () => {
            try {
                const [wRes, pRes] = await Promise.all([
                    api.get('/warehouses?active=true').catch(() => ({ data: {} })),
                    api.get('/pickup-stations?activeOnly=true').catch(() => ({ data: {} }))
                ])
                if (alive) {
                    setWarehouses(wRes.data?.warehouses || [])
                    setPickupStations(pRes.data?.stations || [])
                }
            } catch (err) {
                console.error('Failed to load logistics hubs:', err)
            }
        }
        loadMeta()
        fetchSellerSettings()
        return () => { alive = false }
    }, [])

    const toggleOrderSelection = (id) => {
        setSelectedOrderIds(prev =>
            prev.includes(id) ? prev.filter(oid => oid !== id) : [...prev, id]
        )
    }

    const toggleAllSelection = () => {
        const confirmableRows = rows.filter(isConfirmableOrder)
        if (selectedOrderIds.length === confirmableRows.length && confirmableRows.length > 0) {
            setSelectedOrderIds([])
        } else {
            setSelectedOrderIds(confirmableRows.map(r => r.id))
        }
    }

    const handleExportCsv = () => {
        if (!rows.length) {
            toast.info('No sales on this page to export.')
            return
        }
        const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
        const headers = ['Order Number', 'Status', 'Return Status', 'Seller Earnings (KES)', 'Customer Total (KES)', 'Items', 'Customer', 'Routing', 'Created At']
        const csvRows = [
            headers.join(','),
            ...rows.map(o => {
                const itemsSummary = (o.OrderItems || []).map(it => `${it.itemLabel || it.name} x${it.quantity}`).join('; ')
                return [
                    escapeCell(o.orderNumber),
                    escapeCell(o.status),
                    escapeCell(o.returnStatus || 'none'),
                    Number(o.sellerTotal || 0).toFixed(2),
                    Number(o.customerTotal || o.total || 0).toFixed(2),
                    escapeCell(itemsSummary),
                    escapeCell(o.customerName || o.user?.name || 'Customer'),
                    escapeCell(o.adminRoutingStrategy || o.deliveryMethod || ''),
                    escapeCell(new Date(o.createdAt).toISOString())
                ].join(',')
            })
        ].join('\n')
        const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `my-sales-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`
        link.click()
        URL.revokeObjectURL(url)
    }

    const openConfirmModal = (orderOrIds) => {
        const target = Array.isArray(orderOrIds) ? rows.find(r => r.id === orderOrIds[0]) : orderOrIds
        if (!target) return
        setSelectedOrder(target)
        const ffOnly = isFastFoodOnlyOrder(target)
        if (target.adminRoutingStrategy === 'warehouse' && target.destinationWarehouseId) {
            setShippingType('shipped_from_seller')
            setDestinationType('warehouse')
            setSelectedWarehouseId(target.destinationWarehouseId)
        } else if (target.adminRoutingStrategy === 'pick_station' && target.destinationPickStationId) {
            setShippingType('shipped_from_seller')
            setDestinationType('pickup_station')
            setSelectedPickupStationId(target.destinationPickStationId)
        } else if (ffOnly || target.adminRoutingStrategy === 'direct_delivery') {
            setShippingType('collected_from_seller')
        } else {
            const def = sellerSettings.defaultProductShippingType === 'seller_to_warehouse'
                ? 'shipped_from_seller'
                : (sellerSettings.defaultProductShippingType || 'collected_from_seller')
            setShippingType(def)
        }
        const dl = new Date()
        dl.setHours(dl.getHours() + 24)
        setSubmissionDeadline(dl.toISOString())
        setShowConfirmModal(true)
    }

    const fetchSellerSettings = async () => {
        try {
            const res = await api.get('/auth/me')
            if (res.data) {
                const rawShip = res.data.defaultProductShippingType
                setSellerSettings({
                    autoConfirmFastFood: res.data.autoConfirmFastFood || false,
                    autoConfirmProducts: res.data.autoConfirmProducts || false,
                    defaultProductShippingType: rawShip === 'seller_to_warehouse' ? 'shipped_from_seller' : (rawShip || 'collected_from_seller')
                })
            }
        } catch (err) {
            console.error('Failed to fetch seller settings:', err)
        }
    }

    const handleSaveSettings = async (newSettings) => {
        try {
            setIsSavingSettings(true)
            const res = await api.patch('/seller/settings', newSettings)
            if (res.data.success) {
                setSellerSettings(res.data.settings)
                setShowSettingsModal(false)
                toast.success('Logistics preferences updated!')
            }
        } catch (err) {
            toast.error(err.response?.data?.error || err.message)
        } finally {
            setIsSavingSettings(false)
        }
    }

    useEffect(() => {
        const socket = getSocket()
        const handleStatusUpdate = (data) => {
            setRows(prev => prev.map(o => o.id === data.orderId ? { ...o, ...data } : o))
            setSelectedOrder(cur => (cur && cur.id === data.orderId) ? { ...cur, ...data } : cur)
        }
        const handleNewOrder = () => {
            if (activeTab === 'pending') loadOrders(false)
        }
        const handleOrderMessage = (data) => {
            if (selectedOrderRef.current && selectedOrderRef.current.id === data.orderId) {
                loadCommunicationLog(data.orderId)
            }
        }
        const handleHandoverGenerated = (data) => {
            setRows(prev => prev.map(o => o.id === data.orderId ? { ...o, activeHandoverCode: true } : o))
            toast.info(`New Handover Code generated for ${data.label || 'order'}.`)
        }
        socket.on('orderStatusUpdate', handleStatusUpdate)
        socket.on('orderNotification', handleNewOrder)
        socket.on('orderMessage', handleOrderMessage)
        socket.on('handover:generated', handleHandoverGenerated)
        return () => {
            socket.off('orderStatusUpdate', handleStatusUpdate)
            socket.off('orderNotification', handleNewOrder)
            socket.off('orderMessage', handleOrderMessage)
            socket.off('handover:generated', handleHandoverGenerated)
        }
    }, [activeTab, loadOrders])

    const handleConfirmOrder = async (orderIdOrIds) => {
        if (processingOrderId) return
        const isBulk = Array.isArray(orderIdOrIds)
        setProcessingOrderId(isBulk ? 'bulk' : orderIdOrIds)
        try {
            const fastFoodOnly = isFastFoodOnlyOrder(selectedOrder)
            const payload = {
                shippingType: fastFoodOnly ? null : shippingType,
                warehouseId: fastFoodOnly ? null : ((shippingType === 'shipped_from_seller' && destinationType === 'warehouse') ? (selectedWarehouseId || null) : null),
                pickupStationId: fastFoodOnly ? null : ((shippingType === 'shipped_from_seller' && destinationType === 'pickup_station') ? (selectedPickupStationId || null) : null),
                submissionDeadline: fastFoodOnly ? null : (shippingType === 'shipped_from_seller' ? submissionDeadline : null),
                message: message || null
            }

            const res = isBulk
                ? await api.post('/orders/bulk-seller-confirm', { orderIds: orderIdOrIds, ...payload })
                : await api.post(`/orders/${orderIdOrIds}/seller-confirm`, payload)

            if (res.data.success) {
                const successIds = isBulk ? (res.data.results?.success || []) : [orderIdOrIds]
                const nextStatus = fastFoodOnly
                    ? (selectedOrder?.adminRoutingStrategy === 'fastfood_pickup_point' ? 'seller_confirmed' : 'awaiting_delivery_assignment')
                    : 'seller_confirmed'

                setRows(prev => prev.map(order =>
                    successIds.includes(order.id)
                        ? { ...order, sellerConfirmed: true, shippingType: fastFoodOnly ? order.shippingType : shippingType, status: nextStatus }
                        : order
                ))
                setShowConfirmModal(false)
                setMessage('')
                setSelectedOrderIds([])
                toast.success(isBulk
                    ? `Confirmed ${successIds.length} orders${res.data.results?.failed?.length ? ` (${res.data.results.failed.length} failed)` : ''}!`
                    : 'Order confirmed successfully!'
                )
                loadOrders(false)
            }
        } catch (error) {
            toast.error(error.response?.data?.error || error.response?.data?.message || error.message)
        } finally {
            setProcessingOrderId(null)
        }
    }

    const loadCommunicationLog = async (orderId) => {
        try {
            const res = await api.get(`/orders/${orderId}/communication`)
            const logs = Array.isArray(res.data) ? res.data : (res.data?.communicationLog || res.data?.log || [])
            setCommunicationLog(logs)
        } catch (error) {
            console.error('Failed to load communication log:', error)
            setCommunicationLog([])
        }
    }

    const handleSendMessage = async (orderId) => {
        if (!message.trim()) return
        try {
            const res = await api.post(`/orders/${orderId}/message`, { message: message.trim() })
            if (res.data.success) {
                setCommunicationLog(res.data.communicationLog || res.data.log || [...communicationLog, res.data.newMessage].filter(Boolean))
                setMessage('')
            }
        } catch (error) {
            toast.error('Failed to send message: ' + (error.response?.data?.error || error.response?.data?.message || error.message))
        }
    }

    const handleAssignDriver = async (orderId, assignmentData) => {
        try {
            const res = await api.patch(`/orders/${orderId}/assign`, assignmentData)
            if (res.data.success) {
                toast.success('Driver assigned successfully')
                loadOrders(false)
            }
        } catch (error) {
            toast.error(error.response?.data?.error || error.response?.data?.message || error.message)
        }
    }

    const getOrderItemImage = (item) => {
        if (!item) return null;
        if (item.FastFood || item.fastFood) {
            const f = item.FastFood || item.fastFood;
            return f.mainImage || f.image || f.coverImage;
        }
        if (item.Product || item.product) {
            const p = item.Product || item.product;
            const firstImage = (imgField) => {
                if (!imgField) return null;
                if (Array.isArray(imgField)) return imgField[0];
                if (typeof imgField === 'string' && imgField.startsWith('[')) {
                    try { return JSON.parse(imgField)[0]; } catch (e) { return null; }
                }
                return imgField;
            };
            return p.coverImage || p.mainImage || firstImage(p.images) || firstImage(p.galleryImages) || p.image;
        }
        return item.image || item.imageUrl || null;
    }

    const getStatusBadge = (status) => {
        const badges = {
            'order_placed': 'bg-amber-100 text-amber-700 border border-amber-200',
            'paid': 'bg-lime-100 text-lime-700 border border-lime-200',
            'seller_confirmed': 'bg-blue-100 text-blue-700 border border-blue-200',
            'super_admin_confirmed': 'bg-indigo-100 text-indigo-700 border border-indigo-200',
            'awaiting_delivery_assignment': 'bg-violet-100 text-violet-700 border border-violet-200',
            'processing': 'bg-purple-100 text-purple-700 border border-purple-200',
            'en_route_to_warehouse': 'bg-cyan-100 text-cyan-700 border border-cyan-200',
            'at_warehouse': 'bg-teal-100 text-teal-700 border border-teal-200',
            'en_route_to_pick_station': 'bg-cyan-100 text-cyan-700 border border-cyan-200',
            'at_pick_station': 'bg-teal-100 text-teal-700 border border-teal-200',
            'ready_for_pickup': 'bg-emerald-100 text-emerald-700 border border-emerald-200',
            'in_transit': 'bg-sky-100 text-sky-700 border border-sky-200',
            'delivered': 'bg-green-100 text-green-700 border border-green-200',
            'completed': 'bg-gray-900 text-white border border-gray-900',
            'cancelled': 'bg-red-100 text-red-700 border border-red-200',
            'failed': 'bg-rose-100 text-rose-700 border border-rose-200',
            'return_in_progress': 'bg-pink-100 text-pink-700 border border-pink-200',
            'return_approved': 'bg-pink-100 text-pink-700 border border-pink-200',
            'return_at_pick_station': 'bg-pink-100 text-pink-700 border border-pink-200',
            'return_in_transit': 'bg-pink-100 text-pink-700 border border-pink-200',
            'return_at_warehouse': 'bg-pink-100 text-pink-700 border border-pink-200',
            'returned': 'bg-pink-200 text-pink-800 border border-pink-300',
            'return_rejected': 'bg-gray-100 text-gray-700 border border-gray-200'
        }
        return badges[status] || 'bg-gray-100 text-gray-700'
    }



    return (
        <div className="w-full min-h-[1000px] flex flex-col p-4 sm:p-6 relative">
            <div className="flex flex-wrap justify-between items-center mb-4 gap-3">
                <div className="flex-1 min-w-[200px]">
                    <h1 className="text-[clamp(1.1rem,4vw,1.8rem)] font-black text-gray-800 leading-tight">My Sales Management</h1>
                    <p className="text-xs text-gray-500 mt-0.5">Manage sales for products and meals you own or added — confirm, dispatch, assign delivery, and monitor payouts.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => loadOrders(true)}
                        className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-700 shadow-sm hover:bg-gray-50 transition-all active:scale-95"
                        title="Refresh sales"
                    >
                        <FaSync className={loading ? 'animate-spin text-blue-600' : 'text-gray-400'} />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>
                    <button
                        onClick={handleExportCsv}
                        className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-700 shadow-sm hover:bg-gray-50 transition-all active:scale-95"
                        title="Export current view to CSV"
                    >
                        <FaDownload className="text-gray-400" />
                        <span className="hidden sm:inline">Export CSV</span>
                    </button>
                    <button
                        onClick={() => setShowSettingsModal(true)}
                        className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-xl text-[clamp(0.65rem,1.8vw,0.75rem)] font-black text-gray-700 shadow-sm hover:bg-gray-50 transition-all active:scale-95 whitespace-nowrap"
                    >
                        <FaCog className="text-gray-400" />
                        <span className="hidden xs:inline">Logistics Settings</span>
                        <span className="xs:hidden">Settings</span>
                    </button>
                </div>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <div className="bg-white rounded-2xl border border-gray-100 p-3.5 shadow-sm">
                    <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">Pending Sales</p>
                    <p className="text-xl font-black text-blue-600 mt-0.5">{meta.tabCounts?.pending ?? (activeTab === 'pending' ? meta.total : 0)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-amber-100 p-3.5 shadow-sm">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">Action Needed</p>
                    <p className="text-xl font-black text-amber-600 mt-0.5">{meta.tabCounts?.actionNeeded ?? 0}</p>
                </div>
                <div className="bg-white rounded-2xl border border-green-100 p-3.5 shadow-sm">
                    <p className="text-[10px] font-black uppercase tracking-wider text-green-600">Delivered & Finalized</p>
                    <p className="text-xl font-black text-green-600 mt-0.5">{(meta.tabCounts?.delivered ?? 0) + (meta.tabCounts?.finalized ?? 0)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 p-3.5 shadow-sm">
                    <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">Page Earnings</p>
                    <p className="text-xl font-black text-gray-900 mt-0.5">
                        KES {rows.reduce((s, o) => s + Number(o.sellerTotal || 0), 0).toLocaleString()}
                    </p>
                </div>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-5">
                <div className="relative flex-1">
                    <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by Order #, customer name, or product/dish..."
                        className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
                <div className="flex gap-2">
                    {[
                        { id: 'all', label: 'All Types' },
                        { id: 'fastfood', label: 'Fast Food' },
                        { id: 'product', label: 'Products' }
                    ].map(opt => (
                        <button
                            key={opt.id}
                            onClick={() => { setItemTypeFilter(opt.id); setCurrentPage(1) }}
                            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                                itemTypeFilter === opt.id
                                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Bulk Action Bar */}
            {selectedOrderIds.length > 0 && (
                <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] bg-gray-900 text-white px-6 py-4 rounded-3xl shadow-2xl flex items-center gap-6 animate-in slide-in-from-bottom-10 duration-300 border border-white/10 backdrop-blur-xl">
                    <div className="flex flex-col">
                        <span className="text-lg font-black">{selectedOrderIds.length} Selected</span>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Bulk Actions Available</span>
                    </div>
                    <div className="h-8 w-px bg-white/20"></div>
                    <div className="flex gap-3">
                        <button 
                            onClick={() => openConfirmModal(selectedOrderIds)}
                            className="px-6 py-2 bg-green-600 hover:bg-green-700 rounded-xl text-xs font-black uppercase transition-all active:scale-95 shadow-lg shadow-green-900/20"
                        >
                            Confirm All
                        </button>
                        <button 
                            onClick={() => setSelectedOrderIds([])}
                            className="px-6 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-black uppercase transition-all"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Tabs */}
            <div className="flex space-x-2 sm:space-x-4 mb-6 border-b border-gray-200 overflow-x-auto no-scrollbar">
                {[
                    { id: 'pending', label: 'Pending Sales', count: meta.tabCounts?.pending, activeCls: 'border-b-2 border-blue-600 text-blue-600' },
                    { id: 'completed', label: 'Delivered Sales', count: meta.tabCounts?.delivered, activeCls: 'border-b-2 border-blue-600 text-blue-600' },
                    { id: 'finalized', label: 'Finalized Sales', count: meta.tabCounts?.finalized, activeCls: 'border-b-2 border-blue-600 text-blue-600' },
                    { id: 'returns', label: 'Returns', count: meta.tabCounts?.returns, activeCls: 'border-b-2 border-pink-600 text-pink-600' }
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => { setActiveTab(tab.id); setCurrentPage(1); setSelectedOrderIds([]) }}
                        className={`pb-2 px-1 text-[clamp(0.65rem,2.2vw,0.875rem)] font-black transition-all uppercase tracking-tight whitespace-nowrap flex items-center gap-1.5 ${activeTab === tab.id ? tab.activeCls : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <span>{tab.label}</span>
                        {typeof tab.count === 'number' && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${activeTab === tab.id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}>
                                {tab.count}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex-1 flex flex-col min-h-[900px]">
                <div className="overflow-x-auto pb-4">
                    <table className="w-full table-fixed text-sm">
                        <thead className="bg-gray-50 text-gray-700">
                            <tr>
                                <th className="p-1.5 sm:p-3 w-[12%]">
                                    {activeTab === 'pending' && rows.some(isConfirmableOrder) && (
                                        <input 
                                            type="checkbox"
                                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                            checked={selectedOrderIds.length > 0 && selectedOrderIds.length === rows.filter(isConfirmableOrder).length}
                                            onChange={toggleAllSelection}
                                        />
                                    )}
                                </th>
                                <th className="text-left p-1.5 sm:p-3 font-black uppercase tracking-wider text-[9px] w-[53%] md:w-[30%]">Order #</th>
                                <th className="text-left p-1.5 sm:p-3 font-black uppercase tracking-wider text-[9px] w-[35%] md:w-[20%]">Status</th>
                                <th className="hidden md:table-cell text-right p-1.5 sm:p-3 font-black uppercase tracking-wider text-[9px] md:w-[20%]">Earnings</th>
                                <th className="hidden md:table-cell text-left p-1.5 sm:p-3 font-black uppercase tracking-wider text-[9px] md:w-[20%]">Date</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {loading ? (
                                <tr>
                                    <td colSpan="5" className="p-12 text-center text-gray-500">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-8 h-8 border-4 border-blue-600/20 border-t-blue-600 rounded-full animate-spin"></div>
                                            <span className="text-xs font-bold animate-pulse text-blue-600 uppercase tracking-widest">Loading Sales...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="p-12 text-center text-gray-400 font-bold italic text-sm">No {activeTab} sales found.</td>
                                </tr>
                            ) : (
                                rows.map(o => {
                                    const directDeliveryOrder = o.adminRoutingStrategy === 'direct_delivery' || isFastFoodOnlyOrder(o)
                                    const isExpanded = expandedOrderId === o.id
                                    const isSelected = selectedOrderIds.includes(o.id)
                                    const itemCount = (o.OrderItems || []).reduce((a, b) => a + (b.quantity || 0), 0)
                                    return (
                                        <React.Fragment key={o.id}>
                                            <tr 
                                                className={`border-t hover:bg-gray-50 cursor-pointer transition-colors ${isExpanded ? 'bg-blue-50/30' : ''} ${isSelected ? 'bg-blue-50/50' : ''}`}
                                                onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                                            >
                                                <td className="p-1.5 sm:p-3" onClick={e => e.stopPropagation()}>
                                                    {isConfirmableOrder(o) && (
                                                        <input 
                                                            type="checkbox" 
                                                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                                            checked={isSelected}
                                                            onChange={() => toggleOrderSelection(o.id)}
                                                        />
                                                    )}
                                                </td>
                                                <td className="p-1.5 sm:p-3 min-w-0">
                                                    <div className="flex flex-col gap-0.5 min-w-0">
                                                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                                            <span className={`flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}>
                                                                <svg className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
                                                            </span>
                                                            <span className="font-black text-gray-900 text-[11px] truncate">{o.orderNumber}</span>
                                                            {isConfirmableOrder(o) && (
                                                                <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[9px] font-black uppercase">Confirm Needed</span>
                                                            )}
                                                            {o.status === 'seller_confirmed' && o.shippingType === 'shipped_from_seller' && !directDeliveryOrder && (
                                                                <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[9px] font-black uppercase">Dispatch Needed</span>
                                                            )}
                                                            {o.returnStatus && o.returnStatus !== 'none' && (
                                                                <span className="px-1.5 py-0.5 bg-pink-100 text-pink-700 rounded text-[9px] font-black uppercase">Return: {o.returnStatus.replace(/_/g, ' ')}</span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-1.5 ml-5 flex-wrap">
                                                            <span className="text-[10px] text-gray-500 font-semibold">{itemCount} item{itemCount !== 1 ? 's' : ''}</span>
                                                            {o.batch && (
                                                                <span className="px-1.5 py-0.5 bg-blue-50 border border-blue-100 rounded text-[9px] font-black text-blue-600 uppercase flex items-center gap-1">
                                                                    <FaClock className="h-2 w-2" /> {o.batch.name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="p-1.5 sm:p-3 whitespace-nowrap">
                                                                    <span className={`px-2 py-1 rounded-full text-[10px] font-black uppercase tracking-tight ${getStatusBadge(o.status)}`}>
                                                                        {o.status.replace(/_/g, ' ')}
                                                                    </span>
                                                                </td>
                                                                <td className="hidden md:table-cell p-1.5 sm:p-3 text-right font-black text-blue-600 whitespace-nowrap">KES {Number(o.sellerTotal || 0).toLocaleString()}</td>
                                                                <td className="hidden md:table-cell p-1.5 sm:p-3 text-[10px] font-bold text-gray-500 uppercase whitespace-nowrap">{new Date(o.createdAt).toLocaleString()}</td>
                                                            </tr>
                                                            {isExpanded && (
                                                                <tr className="bg-blue-50/20 border-b-2 border-blue-100">
                                                                    <td colSpan="5" className="p-1.5 sm:p-4">
                                                        <div className="sticky left-0 w-[calc(100vw-20px)] sm:w-full ml-0">
                                                            <div className="bg-white rounded-2xl border border-blue-100 shadow-xl p-4 sm:p-6 animate-in slide-in-from-top-4 duration-300">
                                                                <div className="grid grid-cols-2 gap-4 mb-6 pb-6 border-b border-gray-100">
                                                                    <div>
                                                                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Total Earnings</p>
                                                                        <p className="text-lg font-black text-blue-600">KES {Number(o.sellerTotal || 0).toLocaleString()}</p>
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Order Date</p>
                                                                        <p className="text-[11px] font-black text-gray-900 uppercase">{new Date(o.createdAt).toLocaleDateString()}</p>
                                                                        <p className="text-[9px] font-bold text-gray-400">{new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                                    </div>
                                                                </div>

                                                                <div className="flex justify-between items-center mb-6">
                                                                  <h4 className="text-[10px] font-black text-blue-600 uppercase tracking-[0.2em]">Ordered Items ({itemCount})</h4>
                                                                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Ref: {o.orderNumber}</span>
                                                                </div>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                                                                    {(o.OrderItems || []).map((item) => (
                                                                        <div key={item.id} className="flex items-start gap-4 p-4 bg-gray-50/50 rounded-2xl border border-gray-100 hover:border-blue-200 transition-colors">
                                                                            <div className="w-14 h-14 bg-white rounded-xl overflow-hidden border border-gray-100 flex-shrink-0 shadow-sm mt-0.5">
                                                                                <img
                                                                                    src={resolveImageUrl(getOrderItemImage(item))}
                                                                                    alt={item.name}
                                                                                    className="w-full h-full object-cover"
                                                                                    onError={(e) => { e.currentTarget.src = FALLBACK_IMAGE; }}
                                                                                />
                                                                            </div>
                                                                            <div className="min-w-0 flex-1">
                                                                                <p className="text-sm font-black text-gray-900 leading-tight mb-1">{item.itemLabel || item.name || item.Product?.name || item.FastFood?.name}</p>
                                                                                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wide">Qty: {item.quantity} × KES {getItemUnitBasePrice(item).toLocaleString()}</p>
                                                                                <p className="text-sm font-black text-blue-600 mt-1">KES {(getItemUnitBasePrice(item) * (item.quantity || 0)).toLocaleString()}</p>
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>

                                                                {o.deliveryAgentId && !o.sellerHandoverConfirmed && !['delivered', 'completed', 'failed', 'cancelled', 'in_transit'].includes(o.status) && (
                                                                    <div className="mb-6 p-5 rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 space-y-4 shadow-inner">
                                                                        <div>
                                                                            <p className="text-xs font-black text-indigo-900 uppercase tracking-wider">Handover & Release Code</p>
                                                                            <p className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider mt-0.5">
                                                                                Agent Assigned: <span className="text-indigo-800 font-extrabold">{o.deliveryAgent?.name || `Agent #${o.deliveryAgentId}`}</span>
                                                                            </p>
                                                                        </div>
                                                                        <HandoverCodeWidget
                                                                            orderId={o.id}
                                                                            handoverType="seller_to_agent"
                                                                            mode="giver"
                                                                            onConfirmed={() => loadOrders(false)}
                                                                        />
                                                                    </div>
                                                                )}

                                                                {/* Actions Section */}
                                                                <div className="pt-6 border-t border-gray-100">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-4">Available Actions</p>
                                                                    <div className="flex flex-wrap gap-1.5 sm:gap-3">
                                                                        {isConfirmableOrder(o) && (
                                                                            <button
                                                                                onClick={(e) => { e.stopPropagation(); openConfirmModal(o) }}
                                                                                className="flex-1 min-w-[90px] px-2 py-2.5 bg-green-600 text-white text-[9px] xs:text-[10px] font-black uppercase rounded-xl shadow-md hover:bg-green-700 active:scale-95 transition-all flex items-center justify-center gap-1"
                                                                            >
                                                                                <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                                                                                <span className="truncate">Confirm</span>
                                                                            </button>
                                                                        )}
                                                                        {o.status === 'seller_confirmed' && o.shippingType === 'shipped_from_seller' && !directDeliveryOrder && (
                                                                            <button
                                                                                onClick={(e) => { e.stopPropagation(); setSelectedOrder(o); setShowDispatchModal(true) }}
                                                                                className="flex-1 min-w-[90px] px-2 py-2.5 bg-indigo-600 text-white text-[9px] xs:text-[10px] font-black uppercase rounded-xl shadow-md hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center gap-1"
                                                                            >
                                                                                <FaTruck size={12} className="flex-shrink-0" />
                                                                                <span className="truncate">Dispatch</span>
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); setSelectedOrder(o); setShowMessageModal(true); loadCommunicationLog(o.id) }}
                                                                            className="flex-1 min-w-[90px] px-2 py-2.5 bg-blue-600 text-white text-[9px] xs:text-[10px] font-black uppercase rounded-xl shadow-md hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-1"
                                                                        >
                                                                            <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
                                                                            <span className="truncate">Order Log</span>
                                                                        </button>
                                                                        {o.userId && (
                                                                            <button
                                                                                onClick={(e) => { e.stopPropagation(); setSelectedOrder(o); setActiveChat({ orderId: o.id, receiverId: o.userId, receiverName: o.user?.name || o.customerName || 'Customer' }) }}
                                                                                className="flex-1 min-w-[90px] px-2 py-2.5 bg-teal-600 text-white text-[9px] xs:text-[10px] font-black uppercase rounded-xl shadow-md hover:bg-teal-700 active:scale-95 transition-all flex items-center justify-center gap-1"
                                                                            >
                                                                                <FaComments size={12} className="flex-shrink-0" />
                                                                                <span className="truncate">Customer Chat</span>
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); setSelectedOrder(o); setShowDetailsModal(true) }}
                                                                            className="flex-1 min-w-[90px] px-2 py-2.5 bg-gray-600 text-white text-[9px] xs:text-[10px] font-black uppercase rounded-xl shadow-md hover:bg-gray-700 active:scale-95 transition-all flex items-center justify-center gap-1"
                                                                        >
                                                                            <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                                                            <span className="truncate">Details</span>
                                                                        </button>
                                                                        {['order_placed', 'seller_confirmed', 'super_admin_confirmed', 'awaiting_delivery_assignment', 'en_route_to_warehouse', 'at_warehouse', 'ready_for_pickup'].includes(o.status) && (
                                                                            <button
                                                                                onClick={(e) => { e.stopPropagation(); setOrderToAssign(o); setIsAssignModalOpen(true) }}
                                                                                className="flex-1 min-w-[90px] px-2 py-2.5 bg-blue-500 text-white text-[9px] xs:text-[10px] font-black uppercase rounded-xl shadow-md hover:bg-blue-600 active:scale-95 transition-all flex items-center justify-center gap-1"
                                                                            >
                                                                                <FaTruck size={12} className="flex-shrink-0" />
                                                                                <span className="truncate">Assign</span>
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {meta.totalPages > 1 && (
                    <div className="p-4 bg-gray-50 border-t flex justify-between items-center">
                        <span className="text-[10px] font-bold text-gray-500 uppercase">Page {meta.page} of {meta.totalPages} • Total {meta.total} Sales</span>
                        <div className="flex gap-2">
                            <button
                                disabled={currentPage === 1}
                                onClick={() => setCurrentPage(prev => prev - 1)}
                                className="px-4 py-1 bg-white border rounded-lg text-xs font-bold disabled:opacity-50 active:scale-95 transition-all"
                            >
                                Previous
                            </button>
                            <button
                                disabled={currentPage === meta.totalPages}
                                onClick={() => setCurrentPage(prev => prev + 1)}
                                className="px-4 py-1 bg-white border rounded-lg text-xs font-bold disabled:opacity-50 active:scale-95 transition-all"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Modals - These stay largely the same but with UI tweaks for consistency */}
            <DeliveryAssignmentModal
                isOpen={isAssignModalOpen}
                order={orderToAssign}
                onClose={() => { setIsAssignModalOpen(false); setOrderToAssign(null); }}
                onAssign={handleAssignDriver}
            />

            {/* Logistics Settings Modal */}
            {showSettingsModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-black text-gray-900">Admin Sales Settings</h3>
                            <button onClick={() => setShowSettingsModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors"><FaTimes /></button>
                        </div>
                        
                        <div className="space-y-6">
                            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                <div>
                                    <p className="text-sm font-black text-gray-900">Auto-Confirm FastFood</p>
                                    <p className="text-[10px] text-gray-500 font-bold uppercase">Confirm fries/food orders instantly</p>
                                </div>
                                <input 
                                    type="checkbox" 
                                    checked={sellerSettings.autoConfirmFastFood}
                                    onChange={e => setSellerSettings({...sellerSettings, autoConfirmFastFood: e.target.checked})}
                                    className="w-5 h-5 rounded-lg border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                            </div>
                            
                            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                <div>
                                    <p className="text-sm font-black text-gray-900">Auto-Confirm Products</p>
                                    <p className="text-[10px] text-gray-500 font-bold uppercase">Confirm generic products instantly</p>
                                </div>
                                <input 
                                    type="checkbox" 
                                    checked={sellerSettings.autoConfirmProducts}
                                    onChange={e => setSellerSettings({...sellerSettings, autoConfirmProducts: e.target.checked})}
                                    className="w-5 h-5 rounded-lg border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                            </div>

                            {sellerSettings.autoConfirmProducts && (
                                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200">
                                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2.5">Default Product Routing</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setSellerSettings({...sellerSettings, defaultProductShippingType: 'collected_from_seller'})}
                                            className={`p-3 rounded-xl border text-[10px] font-black uppercase transition-all ${sellerSettings.defaultProductShippingType === 'collected_from_seller' ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-white border-gray-200 text-gray-600'}`}
                                        >
                                            Request Collection
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSellerSettings({...sellerSettings, defaultProductShippingType: 'shipped_from_seller'})}
                                            className={`p-3 rounded-xl border text-[10px] font-black uppercase transition-all ${['shipped_from_seller', 'seller_to_warehouse'].includes(sellerSettings.defaultProductShippingType) ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-white border-gray-200 text-gray-600'}`}
                                        >
                                            Drop at Warehouse
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="flex gap-3 mt-8">
                            <button 
                                onClick={() => setShowSettingsModal(false)}
                                className="flex-1 py-3 bg-gray-100 text-gray-700 text-xs font-black uppercase rounded-2xl hover:bg-gray-200 transition-all"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={() => handleSaveSettings(sellerSettings)}
                                disabled={isSavingSettings}
                                className="flex-1 py-3 bg-blue-600 text-white text-xs font-black uppercase rounded-2xl shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50"
                            >
                                {isSavingSettings ? 'Saving...' : 'Save Settings'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Chat Modal */}
            {activeChat && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100">
                        <div className="flex justify-between items-center p-4 border-b">
                            <h3 className="font-black text-gray-900">Chat with Customer</h3>
                            <button onClick={() => setActiveChat(null)} className="text-gray-400 hover:text-gray-600"><FaTimes /></button>
                        </div>
                        <DeliveryChat 
                            orderId={activeChat.orderId} 
                            receiverId={activeChat.receiverId} 
                            receiverName={activeChat.receiverName} 
                        />
                    </div>
                </div>
            )}

            {/* Confirm Order Modal */}
            {showConfirmModal && selectedOrder && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl">
                        {(() => {
                            const ffOnly = isFastFoodOnlyOrder(selectedOrder)
                            const requiresHub = !ffOnly && shippingType === 'shipped_from_seller' && selectedOrder.adminRoutingStrategy !== 'direct_delivery'
                            return (
                                <>
                                    <h3 className="text-xl font-black mb-4">
                                        {selectedOrderIds.length > 1 ? `Bulk Confirm ${selectedOrderIds.length} Orders` : `Confirm Order #${selectedOrder.orderNumber}`}
                                    </h3>

                                    {selectedOrder.adminRoutingStrategy === 'direct_delivery' || ffOnly ? (
                                        <div className="mb-4 p-4 bg-green-50 rounded-2xl border border-green-200">
                                            <p className="text-[10px] font-black text-green-800 uppercase tracking-widest mb-1">Direct Delivery Order</p>
                                            <p className="text-xs text-gray-700">A delivery agent will be assigned to collect items and deliver directly to the customer.</p>
                                            <p className="text-xs font-bold mt-2">📍 {selectedOrder.deliveryAddress || 'Customer address on file'}</p>
                                        </div>
                                    ) : (
                                        <div className="mb-4">
                                            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">Shipping Type</label>
                                            <select
                                                value={shippingType}
                                                onChange={e => setShippingType(e.target.value)}
                                                className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-bold focus:ring-2 focus:ring-blue-500"
                                            >
                                                <option value="shipped_from_seller">Deliver to Warehouse / Station</option>
                                                <option value="collected_from_seller">Direct Pickup by Logistics</option>
                                            </select>
                                        </div>
                                    )}

                                    {requiresHub && (
                                        <div className="mb-4 p-4 bg-blue-50 rounded-2xl border border-blue-100 space-y-3">
                                            <div className="flex bg-white p-1 rounded-xl border border-blue-200">
                                                <button
                                                    type="button"
                                                    onClick={() => setDestinationType('warehouse')}
                                                    disabled={!!selectedOrder.destinationWarehouseId || !!selectedOrder.destinationPickStationId}
                                                    className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded-lg ${destinationType === 'warehouse' ? 'bg-blue-600 text-white' : 'text-blue-600'}`}
                                                >
                                                    Warehouse
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDestinationType('pickup_station')}
                                                    disabled={!!selectedOrder.destinationWarehouseId || !!selectedOrder.destinationPickStationId}
                                                    className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded-lg ${destinationType === 'pickup_station' ? 'bg-blue-600 text-white' : 'text-blue-600'}`}
                                                >
                                                    Pickup Station
                                                </button>
                                            </div>
                                            {destinationType === 'warehouse' ? (
                                                <select
                                                    className="w-full p-3 border border-blue-200 rounded-xl bg-white text-sm font-bold"
                                                    value={selectedWarehouseId}
                                                    onChange={e => setSelectedWarehouseId(e.target.value)}
                                                    disabled={!!selectedOrder.destinationWarehouseId}
                                                >
                                                    <option value="">-- Choose Warehouse --</option>
                                                    {warehouses.map(w => (
                                                        <option key={w.id} value={w.id}>{w.name} - {w.town || w.address}</option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <select
                                                    className="w-full p-3 border border-blue-200 rounded-xl bg-white text-sm font-bold"
                                                    value={selectedPickupStationId}
                                                    onChange={e => setSelectedPickupStationId(e.target.value)}
                                                    disabled={!!selectedOrder.destinationPickStationId}
                                                >
                                                    <option value="">-- Choose Pickup Station --</option>
                                                    {pickupStations.map(ps => (
                                                        <option key={ps.id} value={ps.id}>{ps.name} ({ps.location})</option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    )}

                                    <div className="mb-4">
                                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">Note (Optional)</label>
                                        <textarea
                                            value={message}
                                            onChange={e => setMessage(e.target.value)}
                                            rows={2}
                                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm"
                                            placeholder="Special handling or routing note..."
                                        />
                                    </div>

                                    <div className="flex gap-3">
                                        <button onClick={() => setShowConfirmModal(false)} className="flex-1 py-3.5 bg-gray-100 text-gray-700 text-xs font-black uppercase rounded-2xl">Cancel</button>
                                        <button
                                            onClick={() => handleConfirmOrder(selectedOrderIds.length > 1 ? selectedOrderIds : selectedOrder.id)}
                                            disabled={!!processingOrderId}
                                            className="flex-1 py-3.5 bg-green-600 text-white text-xs font-black uppercase rounded-2xl shadow-lg shadow-green-200 disabled:opacity-50"
                                        >
                                            {processingOrderId ? 'Confirming...' : (selectedOrderIds.length > 1 ? `Confirm ${selectedOrderIds.length}` : 'Confirm Order')}
                                        </button>
                                    </div>
                                </>
                            )
                        })()}
                    </div>
                </div>
            )}

            {/* Order Communication Modal */}
            {showMessageModal && selectedOrder && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-black text-gray-900">Order Log & Chat — #{selectedOrder.orderNumber}</h3>
                            <button onClick={() => setShowMessageModal(false)} className="text-gray-400 hover:text-gray-600"><FaTimes /></button>
                        </div>
                        <div className="flex-1 overflow-y-auto mb-4 border rounded-2xl p-4 bg-gray-50 min-h-[220px]">
                            {communicationLog.length === 0 ? (
                                <p className="text-gray-500 text-center italic mt-10 text-sm">No messages yet. Start the conversation!</p>
                            ) : (
                                <div className="flex flex-col gap-2.5">
                                    {communicationLog.map((msg, idx) => {
                                        const isMe = String(msg.senderId || '') === String(user?.id || '')
                                        return (
                                            <div key={idx} className={`max-w-[80%] p-3 rounded-2xl ${isMe ? 'bg-blue-100 self-end ml-auto' : 'bg-white border self-start'}`}>
                                                <div className="flex justify-between items-baseline gap-4 mb-1">
                                                    <span className="text-xs font-bold text-gray-700">{msg.senderName || msg.sender}</span>
                                                    <span className="text-[10px] text-gray-500">{new Date(msg.timestamp).toLocaleString()}</span>
                                                </div>
                                                <p className="text-sm text-gray-900">{msg.message}</p>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={message}
                                onChange={e => setMessage(e.target.value)}
                                className="flex-1 p-3 border rounded-xl text-sm"
                                placeholder="Type a note or message..."
                                onKeyDown={e => e.key === 'Enter' && message.trim() && handleSendMessage(selectedOrder.id)}
                            />
                            <button
                                onClick={() => handleSendMessage(selectedOrder.id)}
                                disabled={!message.trim()}
                                className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 disabled:opacity-50"
                            >
                                Send
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Dispatch Details Modal */}
            <DispatchDetailsModal
                isOpen={showDispatchModal}
                onClose={() => setShowDispatchModal(false)}
                order={selectedOrder}
                initialEta={selectedOrder?.submissionDeadline}
                onConfirm={async (data) => {
                    try {
                        const res = await api.patch(`/orders/${selectedOrder.id}/seller-status`, {
                            status: 'en_route_to_warehouse',
                            ...data
                        })
                        if (res.data.success) {
                            setRows(prev => prev.map(order => order.id === selectedOrder.id ? { ...order, status: 'en_route_to_warehouse' } : order))
                            toast.success('Order dispatched with internal details!')
                            setShowDispatchModal(false)
                        }
                    } catch (err) {
                        toast.error('Failed: ' + (err.response?.data?.error || err.message))
                    }
                }}
            />

            {/* Details Modal */}
            {showDetailsModal && selectedOrder && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative">
                        <button onClick={() => setShowDetailsModal(false)} className="absolute top-6 right-6 text-gray-400 hover:text-gray-600"><FaTimes size={20}/></button>
                        
                        <div className="mb-6">
                            <h3 className="text-2xl font-black text-gray-900">Order #{selectedOrder.orderNumber}</h3>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Placed on {new Date(selectedOrder.createdAt).toLocaleString()}</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                            <div className="bg-blue-50 p-5 rounded-3xl border border-blue-100">
                                <h4 className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-3">Customer Info</h4>
                                <p className="text-sm font-black text-gray-900">{selectedOrder.user?.name || selectedOrder.customerName || 'Guest Customer'}</p>
                                <p className="text-xs font-bold text-blue-700 mt-1">{selectedOrder.user?.phone || selectedOrder.customerPhone || 'No phone on file'}</p>
                                <div className="mt-3 pt-3 border-t border-blue-100">
                                    <p className="text-[9px] font-black text-blue-600 uppercase mb-1">Delivery Address</p>
                                    <p className="text-xs font-bold text-gray-700 leading-relaxed">{selectedOrder.deliveryAddress || selectedOrder.marketingDeliveryAddress || 'N/A'}</p>
                                </div>
                            </div>
                            <div className="bg-gray-50 p-5 rounded-3xl border border-gray-100">
                                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Earnings Summary</h4>
                                <p className="text-3xl font-black text-blue-600">KES {Number(selectedOrder.sellerTotal || 0).toLocaleString()}</p>
                                {selectedOrder.customerTotal > 0 && (
                                    <p className="text-xs font-semibold text-gray-500 mt-1">Customer Item Retail: KES {Number(selectedOrder.customerTotal).toLocaleString()}</p>
                                )}
                                <p className="text-[10px] font-bold text-gray-500 uppercase mt-2">Status: {selectedOrder.status.replace(/_/g, ' ')}</p>
                            </div>
                        </div>

                        <div className="mb-6">
                            <LogisticsDestination order={selectedOrder} />
                        </div>

                        <div className="mb-6">
                            <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Status Lifecycle</h4>
                            <div className="flex flex-wrap gap-3 items-start justify-between">
                                {buildOrderLifecycleSteps(selectedOrder).map((step, idx) => (
                                    <div key={idx} className="flex flex-col items-center gap-1">
                                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${step.done ? 'bg-green-600 text-white shadow' : 'bg-gray-100 text-gray-400'}`}>
                                            {step.done ? '✓' : idx + 1}
                                        </div>
                                        <span className={`text-[9px] font-bold uppercase ${step.done ? 'text-green-700' : 'text-gray-400'}`}>{step.label}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Order Items</h4>
                        <div className="space-y-3 mb-6">
                            {(selectedOrder.OrderItems || []).map(item => (
                                <div key={item.id} className="flex items-center justify-between p-4 border rounded-2xl bg-white shadow-sm">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-xl overflow-hidden border">
                                            <img src={resolveImageUrl(getOrderItemImage(item))} alt={item.name} className="w-full h-full object-cover" onError={(e) => { e.currentTarget.src = FALLBACK_IMAGE }} />
                                        </div>
                                        <div>
                                            <p className="text-sm font-black text-gray-900">{item.itemLabel || item.name}</p>
                                            <p className="text-[10px] text-gray-500 font-bold">Qty: {item.quantity} × KES {getItemUnitBasePrice(item).toLocaleString()}</p>
                                        </div>
                                    </div>
                                    <p className="text-sm font-black text-blue-600">KES {(getItemUnitBasePrice(item) * (item.quantity || 0)).toLocaleString()}</p>
                                </div>
                            ))}
                        </div>

                        <button 
                            onClick={() => setShowDetailsModal(false)}
                            className="w-full py-4 bg-gray-900 text-white text-xs font-black uppercase rounded-2xl shadow-xl active:scale-95 transition-all"
                        >
                            Close Details
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
