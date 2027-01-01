import React, { useEffect, useState } from 'react';
import { jobOpeningApi } from '@/shared/services/api';
import api from '@/shared/services/api';
import { FaPlus, FaEdit, FaTrash, FaCheckCircle, FaTimesCircle, FaClock, FaImage, FaTimes } from 'react-icons/fa';
import CustomDialog from '@/shared/components/CustomDialog';

export default function JobOpeningManagement() {
    const [openings, setOpenings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState({
        role: 'seller',
        title: '',
        description: '',
        requirements: '',
        targetCount: 1,
        deadline: '',
        status: 'active',
        imageUrl: ''
    });
    const [submitting, setSubmitting] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [imagePreview, setImagePreview] = useState(null);

    // Dialog state
    const [dialog, setDialog] = useState({ isOpen: false, title: '', message: '', type: 'info' });

    const fetchOpenings = async () => {
        try {
            setLoading(true);
            const res = await jobOpeningApi.getAll();
            setOpenings(res.data?.data || []);
            setError(null);
        } catch (err) {
            console.error('Failed to fetch job openings:', err);
            setError('Failed to load job openings. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOpenings();
    }, []);

    const handleEdit = (opening) => {
        setEditingId(opening.id);
        setFormData({
            role: opening.role,
            title: opening.title,
            description: opening.description,
            requirements: opening.requirements || '',
            targetCount: opening.targetCount,
            deadline: opening.deadline ? new Date(opening.deadline).toISOString().split('T')[0] : '',
            status: opening.status,
            imageUrl: opening.imageUrl || ''
        });
        setImagePreview(opening.imageUrl || null);
        setShowForm(true);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this job opening? This cannot be undone if there are no applications.')) return;
        try {
            await jobOpeningApi.delete(id);
            setDialog({ isOpen: true, title: 'Deleted', message: 'Job opening deleted successfully.', type: 'success' });
            fetchOpenings();
        } catch (err) {
            setDialog({ isOpen: true, title: 'Error', message: err.response?.data?.message || 'Failed to delete.', type: 'error' });
        }
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            setDialog({ isOpen: true, title: 'Error', message: 'Please select an image file.', type: 'error' });
            return;
        }

        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            setDialog({ isOpen: true, title: 'Error', message: 'Image size must be less than 5MB.', type: 'error' });
            return;
        }

        setUploadingImage(true);
        try {
            const formData = new FormData();
            formData.append('image', file);

            const res = await api.post('/upload/job-opening-image', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (res.data?.success && res.data?.imageUrl) {
                setFormData(prev => ({ ...prev, imageUrl: res.data.imageUrl }));
                setImagePreview(res.data.imageUrl);
                setDialog({ isOpen: true, title: 'Success', message: 'Image uploaded successfully.', type: 'success' });
            }
        } catch (err) {
            console.error('Image upload failed:', err);
            setDialog({ isOpen: true, title: 'Error', message: 'Failed to upload image.', type: 'error' });
        } finally {
            setUploadingImage(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            // Validate image is uploaded
            if (!formData.imageUrl) {
                setDialog({ isOpen: true, title: 'Error', message: 'Please upload a cover image for the job opening.', type: 'error' });
                setSubmitting(false);
                return;
            }

            if (editingId) {
                await jobOpeningApi.update(editingId, formData);
                setDialog({ isOpen: true, title: 'Updated', message: 'Job opening updated successfully.', type: 'success' });
            } else {
                await jobOpeningApi.create(formData);
                setDialog({ isOpen: true, title: 'Created', message: 'Job opening created successfully.', type: 'success' });
            }
            setShowForm(false);
            setEditingId(null);
            setFormData({ role: 'seller', title: '', description: '', requirements: '', targetCount: 1, deadline: '', status: 'active', imageUrl: '' });
            setImagePreview(null);
            fetchOpenings();
        } catch (err) {
            setDialog({ isOpen: true, title: 'Error', message: err.response?.data?.message || 'Failed to save.', type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'active': return <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs flex items-center gap-1"><FaCheckCircle /> Active</span>;
            case 'closed': return <span className="px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs flex items-center gap-1"><FaTimesCircle /> Closed</span>;
            case 'filled': return <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs flex items-center gap-1"><FaCheckCircle /> Filled</span>;
            default: return null;
        }
    };

    return (
        <div className="container-fluid p-4">
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold text-gray-800">Job Opening Management</h1>
                <button
                    onClick={() => { setEditingId(null); setShowForm(true); }}
                    className="btn btn-primary flex items-center gap-2"
                >
                    <FaPlus /> New Opening
                </button>
            </div>

            {error && <div className="p-4 mb-4 bg-red-50 text-red-600 rounded-lg">{error}</div>}

            {showForm && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-[100] flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
                        <h2 className="text-xl font-bold mb-4">{editingId ? 'Edit Job Opening' : 'Create New Job Opening'}</h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Role Type</label>
                                    <select
                                        value={formData.role}
                                        onChange={e => setFormData({ ...formData, role: e.target.value })}
                                        className="w-full p-2 border rounded-lg"
                                        required
                                    >
                                        <option value="seller">Seller</option>
                                        <option value="marketer">Marketer</option>
                                        <option value="delivery_agent">Delivery Agent</option>
                                        <option value="service_provider">Service Provider</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Target Number of People</label>
                                    <input
                                        type="number" min="1"
                                        value={formData.targetCount}
                                        onChange={e => setFormData({ ...formData, targetCount: e.target.value })}
                                        className="w-full p-2 border rounded-lg"
                                        required
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Title</label>
                                <input
                                    type="text"
                                    value={formData.title}
                                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                                    className="w-full p-2 border rounded-lg"
                                    placeholder="e.g. Campus Delivery Agent - North Campus"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Cover Image <span className="text-red-500">*</span></label>
                                <div className="space-y-3">
                                    {imagePreview && (
                                        <div className="relative w-full h-48 rounded-lg overflow-hidden border-2 border-gray-200">
                                            <img
                                                src={imagePreview}
                                                alt="Job opening preview"
                                                className="w-full h-full object-cover"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setImagePreview(null);
                                                    setFormData({ ...formData, imageUrl: '' });
                                                }}
                                                className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                                                title="Remove image"
                                            >
                                                <FaTimes />
                                            </button>
                                        </div>
                                    )}
                                    <div className="flex items-center gap-3">
                                        <label className="flex-1 cursor-pointer">
                                            <div className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 border-2 border-blue-200 rounded-lg hover:bg-blue-100 transition-colors">
                                                <FaImage />
                                                <span className="text-sm font-medium">
                                                    {uploadingImage ? 'Uploading...' : imagePreview ? 'Change Image' : 'Upload Image'}
                                                </span>
                                            </div>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                onChange={handleImageUpload}
                                                disabled={uploadingImage}
                                                className="hidden"
                                            />
                                        </label>
                                    </div>
                                    <p className="text-xs text-gray-500">Recommended: 800x600px, Max 5MB</p>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Description</label>
                                <textarea
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    className="w-full p-2 border rounded-lg h-24"
                                    placeholder="Responsibilities and overview..."
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Requirements (one per line)</label>
                                <textarea
                                    value={formData.requirements}
                                    onChange={e => setFormData({ ...formData, requirements: e.target.value })}
                                    className="w-full p-2 border rounded-lg h-24"
                                    placeholder="- Must have a smartphone\n- Available on weekends..."
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Deadline (Optional)</label>
                                    <input
                                        type="date"
                                        value={formData.deadline}
                                        onChange={e => setFormData({ ...formData, deadline: e.target.value })}
                                        className="w-full p-2 border rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Status</label>
                                    <select
                                        value={formData.status}
                                        onChange={e => setFormData({ ...formData, status: e.target.value })}
                                        className="w-full p-2 border rounded-lg"
                                        required
                                    >
                                        <option value="active">Active</option>
                                        <option value="closed">Closed</option>
                                        <option value="filled">Filled</option>
                                    </select>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 mt-6">
                                <button
                                    type="button"
                                    onClick={() => setShowForm(false)}
                                    className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="btn btn-primary min-w-[100px]"
                                >
                                    {submitting ? 'Saving...' : 'Save Opening'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div className="card shadow-sm border-0 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="table mb-0">
                        <thead className="bg-gray-50 border-bottom">
                            <tr>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Opening</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Role</th>
                                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Filled / Target</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Deadline</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading ? (
                                <tr>
                                    <td colSpan="6" className="p-8 text-center text-gray-400">Loading openings...</td>
                                </tr>
                            ) : openings.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="p-8 text-center text-gray-400">No job openings found.</td>
                                </tr>
                            ) : openings.map(op => (
                                <tr key={op.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-4 py-3">
                                        <div className="font-medium text-gray-900">{op.title}</div>
                                        <div className="text-xs text-gray-500 truncate max-w-[200px]">{op.description}</div>
                                    </td>
                                    <td className="px-4 py-3 capitalize text-sm text-gray-600">
                                        {op.role.replace('_', ' ')}
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        <div className="text-sm font-semibold">{op.approvedCount || 0} / {op.targetCount}</div>
                                        <div className="w-24 h-1.5 bg-gray-100 rounded-full mx-auto mt-1 overflow-hidden">
                                            <div
                                                className={`h-full bg-blue-500 transition-all duration-500`}
                                                style={{ width: `${Math.min(100, ((op.approvedCount || 0) / op.targetCount) * 100)}%` }}
                                            ></div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-sm text-gray-500">
                                        {op.deadline ? new Date(op.deadline).toLocaleDateString() : 'No deadline'}
                                    </td>
                                    <td className="px-4 py-3">
                                        {getStatusBadge(op.status)}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="flex justify-end gap-2">
                                            <button onClick={() => handleEdit(op)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg" title="Edit"><FaEdit /></button>
                                            <button onClick={() => handleDelete(op.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg" title="Delete"><FaTrash /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <CustomDialog
                isOpen={dialog.isOpen}
                onClose={() => setDialog({ ...dialog, isOpen: false })}
                title={dialog.title}
                message={dialog.message}
                type={dialog.type}
            />
        </div>
    );
}
