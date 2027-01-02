import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { jobOpeningApi } from '@/shared/services/api';
import api from '@/shared/services/api';
import { FaPlus, FaEdit, FaTrash, FaCheckCircle, FaTimesCircle, FaClock, FaImage, FaTimes, FaSave, FaRocket, FaFileContract, FaDownload, FaUsers } from 'react-icons/fa';
import CustomDialog from '@/shared/components/CustomDialog';
import { resolveImageUrl } from '@/utils/imageUtils';

const LOCAL_DRAFT_KEY = 'comrades360_job_opening_draft_v1';

const DEFAULT_ROLE_OPTIONS = [
    { value: 'seller', label: 'Seller' },
    { value: 'marketer', label: 'Marketer' },
    { value: 'delivery_agent', label: 'Delivery Agent' },
    { value: 'service_provider', label: 'Service Provider' }
];

const INITIAL_FORM_DATA = {
    role: 'seller',
    title: '',
    description: '',
    imageUrl: '',
    targetCount: 1,
    deadline: '',
    status: 'active',
    jobDescription: '',
    responsibilities: '',
    requirements: '',
    qualifications: '',
    skillsRequired: '',
    experienceRequired: 'not_required',
    workingLocation: '',
    workingHours: 'flexible',
    employmentType: 'commission',
    remuneration: '',
    benefits: '',
    reportingStructure: '',
    applicationProcedure: '',
    selectionProcess: '',
    contractDocumentUrl: '',
    contractDocumentName: ''
};

const readLocalDraft = () => {
    try {
        const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.formData) return null;
        return parsed;
    } catch {
        return null;
    }
};

export default function JobOpeningManagement() {
    const [openings, setOpenings] = useState([]);
    const [adminRoles, setAdminRoles] = useState([]);
    const [isCustomRole, setIsCustomRole] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editingOriginalStatus, setEditingOriginalStatus] = useState(null);
    const [formData, setFormData] = useState(INITIAL_FORM_DATA);
    const [submitting, setSubmitting] = useState(false);
    const [savingDraft, setSavingDraft] = useState(false);
    const [autoSaveState, setAutoSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
    const [uploadingImage, setUploadingImage] = useState(false);
    const [uploadingContract, setUploadingContract] = useState(false);
    const [imagePreview, setImagePreview] = useState(null);
    const [currentSection, setCurrentSection] = useState(1);
    const [hasLocalDraft, setHasLocalDraft] = useState(() => Boolean(readLocalDraft()));
    const [localSavedAt, setLocalSavedAt] = useState(() => readLocalDraft()?.savedAt || null);

    // Refs to keep auto-save debouncing & server draft ID race-free
    const autoDraftIdRef = useRef(null);
    const isAutoSavingRef = useRef(false);
    const lastServerSnapshotRef = useRef('');
    const autoSaveTimerRef = useRef(null);

    // Dialog state
    const [dialog, setDialog] = useState({ isOpen: false, title: '', message: '', type: 'info' });

    const fetchOpenings = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            const res = await jobOpeningApi.getAll();
            setOpenings(res.data?.data || []);
            setError(null);
        } catch (err) {
            console.error('Failed to fetch job openings:', err);
            if (!silent) setError('Failed to load job openings. Please try again.');
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchOpenings();
    }, [fetchOpenings]);

    // Fetch roles created by admin in Role Management
    useEffect(() => {
        let mounted = true;
        api.get('/role-management')
            .then(res => {
                if (!mounted) return;
                const list = Array.isArray(res.data) ? res.data : (res.data?.data || []);
                setAdminRoles(list);
            })
            .catch(err => {
                console.warn('Could not load admin roles for job opening dropdown:', err.message);
            });
        return () => { mounted = false; };
    }, []);

    // Merge built-in role options with admin-created roles (deduped by slug, excluding generic customer)
    const roleOptions = useMemo(() => {
        const map = new Map();
        DEFAULT_ROLE_OPTIONS.forEach(opt => {
            map.set(opt.value, { ...opt, isAdminCreated: false });
        });
        adminRoles.forEach(r => {
            const slug = String(r.id || r.name || '')
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '');
            if (!slug || slug === 'customer') return;
            if (!map.has(slug)) {
                map.set(slug, {
                    value: slug,
                    label: r.name || slug.replace(/_/g, ' '),
                    isAdminCreated: true
                });
            }
        });
        return Array.from(map.values());
    }, [adminRoles]);

    const hasMeaningfulFormContent = (data) => Boolean(
        data.title?.trim() ||
        data.description?.trim() ||
        data.imageUrl ||
        data.jobDescription?.trim() ||
        data.responsibilities?.trim() ||
        data.requirements?.trim() ||
        data.qualifications?.trim() ||
        data.skillsRequired?.trim() ||
        data.workingLocation?.trim() ||
        data.remuneration?.trim() ||
        data.benefits?.trim() ||
        data.reportingStructure?.trim() ||
        data.applicationProcedure?.trim() ||
        data.selectionProcess?.trim() ||
        data.contractDocumentUrl
    );

    const isAutoDraftEligible = showForm && (!editingId || editingOriginalStatus === 'draft');

    // Sync draft automatically to BOTH localStorage and the backend database
    const persistDraftToServer = useCallback(async (dataSnapshot) => {
        if (!hasMeaningfulFormContent(dataSnapshot)) return;
        if (isAutoSavingRef.current) return;

        const payload = { ...dataSnapshot, role: dataSnapshot.role?.trim() || 'seller', status: 'draft' };
        const serialized = JSON.stringify(payload);
        if (serialized === lastServerSnapshotRef.current) return;

        isAutoSavingRef.current = true;
        setAutoSaveState('saving');
        try {
            const targetId = autoDraftIdRef.current;
            if (targetId) {
                await jobOpeningApi.update(targetId, payload);
            } else {
                const res = await jobOpeningApi.create(payload);
                const createdId = res.data?.data?.id;
                if (createdId) {
                    autoDraftIdRef.current = createdId;
                    setEditingId(createdId);
                    setEditingOriginalStatus('draft');
                }
            }
            lastServerSnapshotRef.current = serialized;
            const savedAt = new Date().toISOString();
            setLocalSavedAt(savedAt);
            setAutoSaveState('saved');
            clearLocalDraft();
            fetchOpenings(true);
        } catch (err) {
            console.error('Automatic draft save failed:', err);
            setAutoSaveState('error');
        } finally {
            isAutoSavingRef.current = false;
        }
    }, [fetchOpenings]);

    // Auto-save progress immediately to localStorage and debounced (~1.2s) to the backend
    useEffect(() => {
        if (!isAutoDraftEligible) return;
        if (!hasMeaningfulFormContent(formData)) return;

        const savedAt = new Date().toISOString();
        try {
            if (!autoDraftIdRef.current) {
                localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify({
                    formData,
                    imagePreview,
                    currentSection,
                    savedAt
                }));
                setHasLocalDraft(true);
            }
            setLocalSavedAt(savedAt);
        } catch { /* ignore storage quota errors */ }

        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = setTimeout(() => {
            persistDraftToServer(formData);
        }, 1200);

        return () => {
            if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        };
    }, [formData, imagePreview, currentSection, isAutoDraftEligible, persistDraftToServer]);

    const clearLocalDraft = () => {
        try { localStorage.removeItem(LOCAL_DRAFT_KEY); } catch { /* ignore */ }
        setHasLocalDraft(false);
    };

    const resetFormState = () => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        autoDraftIdRef.current = null;
        lastServerSnapshotRef.current = '';
        setEditingId(null);
        setEditingOriginalStatus(null);
        setAutoSaveState('idle');
        setIsCustomRole(false);
        setFormData(INITIAL_FORM_DATA);
        setImagePreview(null);
        setCurrentSection(1);
    };

    const openNewOpeningModal = () => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        autoDraftIdRef.current = null;
        lastServerSnapshotRef.current = '';
        setEditingId(null);
        setEditingOriginalStatus('draft');
        setAutoSaveState('idle');

        const saved = readLocalDraft();
        if (saved?.formData) {
            const nextRole = saved.formData.role || 'seller';
            const inList = roleOptions.some(opt => opt.value === nextRole);
            setIsCustomRole(!inList && nextRole !== '');
            setFormData({ ...INITIAL_FORM_DATA, ...saved.formData, status: saved.formData.status || 'active' });
            setImagePreview(saved.imagePreview || saved.formData.imageUrl || null);
            setCurrentSection(saved.currentSection || 1);
            setLocalSavedAt(saved.savedAt || null);
        } else {
            setIsCustomRole(false);
            setFormData(INITIAL_FORM_DATA);
            setImagePreview(null);
            setCurrentSection(1);
            setLocalSavedAt(null);
        }
        setShowForm(true);
    };

    const handleDiscardLocalDraft = () => {
        clearLocalDraft();
        setLocalSavedAt(null);
        resetFormState();
    };

    const handleEdit = (opening) => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        const openingRole = opening.role || 'seller';
        const inList = roleOptions.some(opt => opt.value === openingRole);
        setIsCustomRole(!inList);
        const mapped = {
            role: openingRole,
            title: opening.title === 'Untitled Job Opening' ? '' : (opening.title || ''),
            description: opening.description || '',
            imageUrl: opening.imageUrl || '',
            targetCount: opening.targetCount || 1,
            deadline: opening.deadline ? new Date(opening.deadline).toISOString().split('T')[0] : '',
            status: opening.status,
            jobDescription: opening.jobDescription || '',
            responsibilities: opening.responsibilities || '',
            requirements: opening.requirements || '',
            qualifications: opening.qualifications || '',
            skillsRequired: opening.skillsRequired || '',
            experienceRequired: opening.experienceRequired || 'not_required',
            workingLocation: opening.workingLocation || '',
            workingHours: opening.workingHours || 'flexible',
            employmentType: opening.employmentType || 'commission',
            remuneration: opening.remuneration || '',
            benefits: opening.benefits || '',
            reportingStructure: opening.reportingStructure || '',
            applicationProcedure: opening.applicationProcedure || '',
            selectionProcess: opening.selectionProcess || '',
            contractDocumentUrl: opening.contractDocumentUrl || '',
            contractDocumentName: opening.contractDocumentName || ''
        };
        autoDraftIdRef.current = opening.status === 'draft' ? opening.id : null;
        lastServerSnapshotRef.current = opening.status === 'draft' ? JSON.stringify({ ...mapped, status: 'draft' }) : '';
        setEditingId(opening.id);
        setEditingOriginalStatus(opening.status);
        setAutoSaveState(opening.status === 'draft' ? 'saved' : 'idle');
        setLocalSavedAt(opening.updatedAt || null);
        setFormData(mapped);
        setImagePreview(opening.imageUrl || null);
        setShowForm(true);
        setCurrentSection(1);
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

        if (!file.type.startsWith('image/')) {
            setDialog({ isOpen: true, title: 'Error', message: 'Please select an image file.', type: 'error' });
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setDialog({ isOpen: true, title: 'Error', message: 'Image size must be less than 5MB.', type: 'error' });
            return;
        }

        setUploadingImage(true);
        try {
            const formDataUpload = new FormData();
            formDataUpload.append('image', file);

            const res = await api.post('/upload/job-opening-image', formDataUpload, {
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

    const handleContractUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            setDialog({ isOpen: true, title: 'Error', message: 'Contract document must be less than 10MB.', type: 'error' });
            return;
        }

        const allowedTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (!allowedTypes.includes(file.type)) {
            setDialog({ isOpen: true, title: 'Error', message: 'Only PDF, DOC, DOCX, JPG, PNG, or WEBP files are allowed.', type: 'error' });
            return;
        }

        setUploadingContract(true);
        try {
            const fd = new FormData();
            fd.append('document', file);
            const res = await api.post('/upload/job-opening-contract', fd, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (res.data?.success && res.data?.documentUrl) {
                setFormData(prev => ({
                    ...prev,
                    contractDocumentUrl: res.data.documentUrl,
                    contractDocumentName: res.data.documentName || file.name
                }));
                setDialog({ isOpen: true, title: 'Success', message: 'Contract document uploaded successfully.', type: 'success' });
            }
        } catch (err) {
            console.error('Contract upload failed:', err);
            setDialog({ isOpen: true, title: 'Error', message: err.response?.data?.error || 'Failed to upload contract document.', type: 'error' });
        } finally {
            setUploadingContract(false);
            e.target.value = '';
        }
    };

    const handleSubmit = async (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (currentSection < 6) {
            setCurrentSection(prev => Math.min(6, prev + 1));
            return;
        }
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

        // When submitting from the final Publish button on a draft row, promote to active unless user explicitly chose closed/filled/draft
        const targetStatus = (editingOriginalStatus === 'draft' && formData.status === 'draft')
            ? 'active'
            : (formData.status || 'active');
        const isDraftStatus = targetStatus === 'draft';
        setSubmitting(true);
        try {
            if (!isDraftStatus) {
                if (!formData.role?.trim()) {
                    setCurrentSection(1);
                    setDialog({ isOpen: true, title: 'Error', message: 'Please select or enter a Role Type before publishing.', type: 'error' });
                    setSubmitting(false);
                    return;
                }
                if (!formData.title?.trim() || formData.title.trim() === 'Untitled Job Opening') {
                    setCurrentSection(1);
                    setDialog({ isOpen: true, title: 'Error', message: 'Please provide a job title before publishing.', type: 'error' });
                    setSubmitting(false);
                    return;
                }
                if (!formData.imageUrl) {
                    setCurrentSection(1);
                    setDialog({ isOpen: true, title: 'Error', message: 'Please upload a cover image for the job opening.', type: 'error' });
                    setSubmitting(false);
                    return;
                }
                if (!formData.description?.trim()) {
                    setCurrentSection(2);
                    setDialog({ isOpen: true, title: 'Error', message: 'Please provide a brief description in Section 2 before publishing.', type: 'error' });
                    setSubmitting(false);
                    return;
                }
            }

            const payload = { ...formData, status: targetStatus };

            if (editingId) {
                await jobOpeningApi.update(editingId, payload);
                clearLocalDraft();
                setDialog({
                    isOpen: true,
                    title: isDraftStatus ? 'Updated' : 'Published',
                    message: isDraftStatus ? 'Draft updated successfully.' : 'Job opening saved and published!',
                    type: 'success'
                });
            } else {
                await jobOpeningApi.create(payload);
                clearLocalDraft();
                setDialog({ isOpen: true, title: 'Created', message: isDraftStatus ? 'Job opening saved as draft.' : 'Job opening created and published!', type: 'success' });
            }
            setShowForm(false);
            resetFormState();
            fetchOpenings();
        } catch (err) {
            setDialog({ isOpen: true, title: 'Error', message: err.response?.data?.message || 'Failed to save.', type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleSaveAsDraft = async () => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        setSavingDraft(true);
        try {
            const draftPayload = {
                ...formData,
                status: 'draft'
            };

            if (editingId) {
                await jobOpeningApi.update(editingId, draftPayload);
                setDialog({ isOpen: true, title: 'Draft Saved', message: 'Job opening draft updated. It will stay hidden from public applicants until published.', type: 'success' });
            } else {
                await jobOpeningApi.create(draftPayload);
                clearLocalDraft();
                setDialog({ isOpen: true, title: 'Draft Saved', message: 'Job opening saved as draft. You can finish and publish it anytime.', type: 'success' });
            }
            setShowForm(false);
            resetFormState();
            fetchOpenings();
        } catch (err) {
            setDialog({ isOpen: true, title: 'Error', message: err.response?.data?.message || 'Failed to save draft.', type: 'error' });
        } finally {
            setSavingDraft(false);
        }
    };

    const handlePublishDraft = async (opening) => {
        if (!opening.title?.trim() || opening.title === 'Untitled Job Opening' || !opening.description?.trim() || !opening.imageUrl) {
            handleEdit(opening);
            setDialog({
                isOpen: true,
                title: 'Complete Required Fields',
                message: 'Please add a title, cover image, and brief description before publishing this draft.',
                type: 'info'
            });
            return;
        }
        try {
            await jobOpeningApi.update(opening.id, { status: 'active' });
            setDialog({ isOpen: true, title: 'Published', message: `"${opening.title}" is now active on Work With Us.`, type: 'success' });
            fetchOpenings();
        } catch (err) {
            setDialog({ isOpen: true, title: 'Error', message: err.response?.data?.message || 'Failed to publish draft.', type: 'error' });
        }
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'draft': return <span className="px-2 py-1 bg-amber-100 text-amber-800 rounded-full text-xs inline-flex items-center gap-1"><FaSave /> Draft</span>;
            case 'active': return <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs inline-flex items-center gap-1"><FaCheckCircle /> Active</span>;
            case 'closed': return <span className="px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs inline-flex items-center gap-1"><FaTimesCircle /> Closed</span>;
            case 'filled': return <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs inline-flex items-center gap-1"><FaCheckCircle /> Filled</span>;
            default: return null;
        }
    };

    const renderFormSection = () => {
        switch (currentSection) {
            case 1: // Basic Information
                return (
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">Section 1: Basic Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium mb-1">Role Type <span className="text-red-500">*</span></label>
                                <select
                                    value={isCustomRole ? '__custom__' : (roleOptions.some(o => o.value === formData.role) ? formData.role : '__custom__')}
                                    onChange={e => {
                                        const val = e.target.value;
                                        if (val === '__custom__') {
                                            setIsCustomRole(true);
                                            setFormData(prev => ({
                                                ...prev,
                                                role: roleOptions.some(o => o.value === prev.role) ? '' : prev.role
                                            }));
                                        } else {
                                            setIsCustomRole(false);
                                            setFormData(prev => ({ ...prev, role: val }));
                                        }
                                    }}
                                    className="w-full p-2 border rounded-lg"
                                    required
                                >
                                    {roleOptions.map(opt => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                    <option value="__custom__">+ Other (Enter Custom Role)...</option>
                                </select>
                                {isCustomRole && (
                                    <div className="mt-2">
                                        <input
                                            type="text"
                                            value={formData.role}
                                            onChange={e => setFormData({ ...formData, role: e.target.value })}
                                            placeholder="Enter custom role name (e.g. Campus Ambassador, Moderator)"
                                            className="w-full p-2 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                            required
                                        />
                                        <p className="text-xs text-gray-500 mt-1">
                                            Enter any role title if it is not listed above or created in Role Management.
                                        </p>
                                    </div>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Number of Positions <span className="text-red-500">*</span></label>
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
                            <label className="block text-sm font-medium mb-1">Job Title <span className="text-red-500">*</span></label>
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
                                    <div className="relative w-full h-48 rounded-lg overflow-hidden border-2 border-gray-200 bg-gray-50">
                                        <img
                                            src={imagePreview}
                                            alt="Job opening preview"
                                            className="w-full h-full object-contain"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setImagePreview(null);
                                                setFormData({ ...formData, imageUrl: '' });
                                            }}
                                            className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                                        >
                                            <FaTimes />
                                        </button>
                                    </div>
                                )}
                                <label className="cursor-pointer block">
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
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Application Deadline</label>
                            <input
                                type="date"
                                value={formData.deadline}
                                onChange={e => setFormData({ ...formData, deadline: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                            />
                        </div>
                    </div>
                );

            case 2: // Job Description
                return (
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">Section 2: Job Description</h3>
                        <div>
                            <label className="block text-sm font-medium mb-1">Brief Description <span className="text-red-500">*</span></label>
                            <textarea
                                value={formData.description}
                                onChange={e => setFormData({ ...formData, description: e.target.value })}
                                className="w-full p-2 border rounded-lg h-20"
                                placeholder="Short summary of the position..."
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">What the Person Will Be Doing</label>
                            <textarea
                                value={formData.jobDescription}
                                onChange={e => setFormData({ ...formData, jobDescription: e.target.value })}
                                className="w-full p-2 border rounded-lg h-24"
                                placeholder="Detailed description of day-to-day activities..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Key Responsibilities (one per line)</label>
                            <textarea
                                value={formData.responsibilities}
                                onChange={e => setFormData({ ...formData, responsibilities: e.target.value })}
                                className="w-full p-2 border rounded-lg h-32"
                                placeholder="Pick up orders from sellers&#10;Deliver to customers on time&#10;Handle cash payments..."
                            />
                        </div>
                    </div>
                );

            case 3: // Requirements
                return (
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">Section 3: Requirements</h3>
                        <div>
                            <label className="block text-sm font-medium mb-1">General Requirements (one per line)</label>
                            <textarea
                                value={formData.requirements}
                                onChange={e => setFormData({ ...formData, requirements: e.target.value })}
                                className="w-full p-2 border rounded-lg h-24"
                                placeholder="Must have a smartphone&#10;Available on weekends..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Qualifications (Academic/Professional)</label>
                            <textarea
                                value={formData.qualifications}
                                onChange={e => setFormData({ ...formData, qualifications: e.target.value })}
                                className="w-full p-2 border rounded-lg h-20"
                                placeholder="e.g. KCSE Certificate, Diploma in Marketing..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Skills Required</label>
                            <textarea
                                value={formData.skillsRequired}
                                onChange={e => setFormData({ ...formData, skillsRequired: e.target.value })}
                                className="w-full p-2 border rounded-lg h-20"
                                placeholder="Communication, computer skills, marketing..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Experience Required</label>
                            <select
                                value={formData.experienceRequired}
                                onChange={e => setFormData({ ...formData, experienceRequired: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                            >
                                <option value="not_required">Not Required</option>
                                <option value="0-1_years">0-1 years</option>
                                <option value="1-3_years">1-3 years</option>
                                <option value="3+_years">3+ years</option>
                            </select>
                        </div>
                    </div>
                );

            case 4: // Work Conditions
                return (
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">Section 4: Work Conditions</h3>
                        <div>
                            <label className="block text-sm font-medium mb-1">Working Location</label>
                            <input
                                type="text"
                                value={formData.workingLocation}
                                onChange={e => setFormData({ ...formData, workingLocation: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                                placeholder="e.g. Nairobi CBD, Remote, Multiple Locations"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Working Hours</label>
                            <select
                                value={formData.workingHours}
                                onChange={e => setFormData({ ...formData, workingHours: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                            >
                                <option value="full-time">Full-time</option>
                                <option value="part-time">Part-time</option>
                                <option value="flexible">Flexible</option>
                                <option value="shifts">Shifts</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Employment Type</label>
                            <select
                                value={formData.employmentType}
                                onChange={e => setFormData({ ...formData, employmentType: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                            >
                                <option value="permanent">Permanent</option>
                                <option value="contract">Contract</option>
                                <option value="casual">Casual</option>
                                <option value="internship">Internship</option>
                                <option value="commission">Commission-based</option>
                            </select>
                        </div>
                    </div>
                );

            case 5: // Compensation
                return (
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">Section 5: Compensation</h3>
                        <div>
                            <label className="block text-sm font-medium mb-1">Remuneration Structure</label>
                            <textarea
                                value={formData.remuneration}
                                onChange={e => setFormData({ ...formData, remuneration: e.target.value })}
                                className="w-full p-2 border rounded-lg h-24"
                                placeholder="e.g. KSh 50 per delivery + bonuses&#10;OR Monthly salary: KSh 25,000&#10;OR 10% commission per sale"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Benefits (one per line)</label>
                            <textarea
                                value={formData.benefits}
                                onChange={e => setFormData({ ...formData, benefits: e.target.value })}
                                className="w-full p-2 border rounded-lg h-24"
                                placeholder="Transport allowance&#10;Meal vouchers&#10;Training opportunities..."
                            />
                        </div>
                    </div>
                );

            case 6: // Management & Process
                return (
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">Section 6: Management & Process</h3>
                        <div>
                            <label className="block text-sm font-medium mb-1">Reporting Structure</label>
                            <input
                                type="text"
                                value={formData.reportingStructure}
                                onChange={e => setFormData({ ...formData, reportingStructure: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                                placeholder="e.g. Reports to Logistics Manager"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Application Procedure</label>
                            <textarea
                                value={formData.applicationProcedure}
                                onChange={e => setFormData({ ...formData, applicationProcedure: e.target.value })}
                                className="w-full p-2 border rounded-lg h-20"
                                placeholder="How and where to apply..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Selection Process</label>
                            <textarea
                                value={formData.selectionProcess}
                                onChange={e => setFormData({ ...formData, selectionProcess: e.target.value })}
                                className="w-full p-2 border rounded-lg h-20"
                                placeholder="e.g. Online application → Phone interview → Practical test"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Contract / Agreement Document (Optional)</label>
                            <p className="text-xs text-gray-500 mb-2">
                                Upload a contract or terms document (PDF, DOC, DOCX, or Image, max 10MB) so applicants can download and review it before applying.
                            </p>
                            {formData.contractDocumentUrl ? (
                                <div className="flex items-center justify-between gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <FaFileContract className="text-blue-600 shrink-0" />
                                        <span className="text-sm font-medium text-blue-900 truncate">
                                            {formData.contractDocumentName || 'Contract Document'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <a
                                            href={resolveImageUrl(formData.contractDocumentUrl)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            download={formData.contractDocumentName || 'Contract-Document'}
                                            className="px-2.5 py-1 text-xs font-semibold bg-white text-blue-700 border border-blue-200 rounded hover:bg-blue-100 inline-flex items-center gap-1"
                                        >
                                            <FaDownload /> Preview
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => setFormData(prev => ({ ...prev, contractDocumentUrl: '', contractDocumentName: '' }))}
                                            className="p-1.5 text-red-600 hover:bg-red-100 rounded"
                                            title="Remove contract document"
                                        >
                                            <FaTimes />
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <label className="cursor-pointer block">
                                    <div className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-50 text-gray-700 border-2 border-dashed border-gray-300 rounded-lg hover:bg-gray-100 transition-colors">
                                        <FaFileContract />
                                        <span className="text-sm font-medium">
                                            {uploadingContract ? 'Uploading Contract...' : 'Upload Contract Document'}
                                        </span>
                                    </div>
                                    <input
                                        type="file"
                                        accept=".pdf,.doc,.docx,image/*"
                                        onChange={handleContractUpload}
                                        disabled={uploadingContract}
                                        className="hidden"
                                    />
                                </label>
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Status</label>
                            <select
                                value={formData.status}
                                onChange={e => setFormData({ ...formData, status: e.target.value })}
                                className="w-full p-2 border rounded-lg"
                                required
                            >
                                <option value="active">Active (Published)</option>
                                <option value="draft">Draft (Hidden from public)</option>
                                <option value="closed">Closed</option>
                                <option value="filled">Filled</option>
                            </select>
                        </div>
                    </div>
                );

            default:
                return null;
        }
    };

    return (
        <div className="container-fluid p-4">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
                <h1 className="text-2xl font-bold text-gray-800">Job Opening Management</h1>
                <div className="flex items-center gap-2">
                    <Link
                        to="/dashboard/users/role-applications"
                        className="px-4 py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg font-medium flex items-center gap-2 text-sm shadow-sm transition-colors"
                    >
                        <FaUsers /> Role Applications
                    </Link>
                    <button
                        onClick={openNewOpeningModal}
                        className="btn btn-primary flex items-center gap-2"
                    >
                        <FaPlus /> New Opening
                    </button>
                </div>
            </div>

            {hasLocalDraft && !showForm && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-amber-900">
                        <span className="font-semibold">Unsaved draft opening in progress</span>
                        {localSavedAt && (
                            <span className="text-xs text-amber-700 ml-2">
                                (auto-saved {new Date(localSavedAt).toLocaleTimeString()})
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={openNewOpeningModal}
                            className="px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700 transition-colors"
                        >
                            Resume Draft
                        </button>
                        <button
                            type="button"
                            onClick={handleDiscardLocalDraft}
                            className="px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 rounded-md transition-colors"
                        >
                            Discard
                        </button>
                    </div>
                </div>
            )}

            {error && <div className="p-4 mb-4 bg-red-50 text-red-600 rounded-lg">{error}</div>}

            {showForm && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-[100] flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-8">
                        <div className="p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <h2 className="text-xl font-bold">
                                    {editingId && editingOriginalStatus !== 'draft'
                                        ? 'Edit Job Opening'
                                        : editingId
                                            ? 'Edit Draft Job Opening'
                                            : 'Create New Job Opening'}
                                </h2>
                                {isAutoDraftEligible && (
                                    <div className="flex items-center gap-2 text-xs px-2.5 py-1 rounded-full border bg-amber-50 border-amber-200 text-amber-800">
                                        <FaSave />
                                        <span>
                                            {autoSaveState === 'saving'
                                                ? 'Auto-saving draft...'
                                                : autoSaveState === 'saved'
                                                    ? `Draft auto-saved${localSavedAt ? ` at ${new Date(localSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                                                    : autoSaveState === 'error'
                                                        ? 'Saved locally (offline)'
                                                        : 'Auto-draft enabled'}
                                        </span>
                                        {hasLocalDraft && !editingId && (
                                            <button
                                                type="button"
                                                onClick={handleDiscardLocalDraft}
                                                className="underline font-semibold ml-1 hover:text-amber-950"
                                            >
                                                Discard
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Progress Indicator (clickable steps) */}
                            <div className="flex items-center justify-between mb-6">
                                {[1, 2, 3, 4, 5, 6].map(num => (
                                    <div key={num} className="flex items-center">
                                        <button
                                            type="button"
                                            onClick={() => setCurrentSection(num)}
                                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${currentSection === num ? 'bg-blue-600 text-white' :
                                                    currentSection > num ? 'bg-green-500 text-white' :
                                                        'bg-gray-200 text-gray-600 hover:bg-gray-300'
                                                }`}
                                        >
                                            {num}
                                        </button>
                                        {num < 6 && <div className="w-8 h-1 bg-gray-200 mx-1"></div>}
                                    </div>
                                ))}
                            </div>

                            <form onSubmit={(e) => { e.preventDefault(); }}>
                                <div className="max-h-[60vh] overflow-y-auto px-2">
                                    {renderFormSection()}
                                </div>

                                <div className="flex flex-wrap justify-between gap-3 mt-6 pt-4 border-t">
                                    <button
                                        key="wizard-prev-btn"
                                        type="button"
                                        onClick={() => {
                                            if (currentSection === 1) {
                                                setShowForm(false);
                                            } else {
                                                setCurrentSection(currentSection - 1);
                                            }
                                        }}
                                        className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                                    >
                                        {currentSection === 1 ? 'Close' : 'Previous'}
                                    </button>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            key="wizard-draft-btn"
                                            type="button"
                                            onClick={handleSaveAsDraft}
                                            disabled={savingDraft || submitting}
                                            className="px-4 py-2 border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 rounded-lg font-medium flex items-center gap-1.5 text-sm disabled:opacity-50"
                                        >
                                            <FaSave />
                                            {savingDraft ? 'Saving Draft...' : 'Save as Draft'}
                                        </button>
                                        {currentSection < 6 ? (
                                            <button
                                                key="wizard-next-btn"
                                                type="button"
                                                onClick={() => setCurrentSection(prev => Math.min(6, prev + 1))}
                                                className="btn btn-primary"
                                            >
                                                Next Section
                                            </button>
                                        ) : (
                                            <button
                                                key="wizard-submit-btn"
                                                type="button"
                                                onClick={handleSubmit}
                                                disabled={submitting || savingDraft}
                                                className="btn btn-primary min-w-[140px]"
                                            >
                                                {submitting
                                                    ? 'Saving...'
                                                    : (!editingId || editingOriginalStatus === 'draft')
                                                        ? 'Save & Publish'
                                                        : 'Save Changes'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            <div className="card shadow-sm border-0 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="table mb-0">
                        <thead className="bg-gray-50 border-bottom">
                            <tr>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Opening</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Role (Positions)</th>
                                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">Applications</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Deadline</th>
                                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
                                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Actions</th>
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
                                        <div className="font-medium text-gray-900 flex items-center gap-2">
                                            <span>{op.title}</span>
                                            {op.contractDocumentUrl && (
                                                <span className="text-[11px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1" title="Contract attached">
                                                    <FaFileContract /> Contract
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-gray-500 truncate max-w-[250px]">{op.description}</div>
                                    </td>
                                    <td className="px-4 py-3 capitalize text-sm text-gray-600">
                                        {op.role?.replace(/_/g, ' ')} <span className="text-gray-800 font-semibold">({op.targetCount || 1})</span>
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        <Link
                                            to="/dashboard/users/role-applications"
                                            className="inline-block hover:text-blue-600 transition-colors"
                                            title="Review applications"
                                        >
                                            <div className="text-sm font-semibold">{op.totalApplications || 0}</div>
                                            <div className="text-xs text-gray-500">({op.approvedCount || 0} approved)</div>
                                        </Link>
                                    </td>
                                    <td className="px-4 py-3 text-sm text-gray-600">
                                        {op.deadline ? new Date(op.deadline).toLocaleDateString() : 'No deadline'}
                                    </td>
                                    <td className="px-4 py-3">{getStatusBadge(op.status)}</td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            {op.status === 'draft' && (
                                                <button
                                                    onClick={() => handlePublishDraft(op)}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 rounded inline-flex items-center gap-1 transition-colors"
                                                    title="Publish Draft"
                                                >
                                                    <FaRocket /> Publish
                                                </button>
                                            )}
                                            <button
                                                onClick={() => handleEdit(op)}
                                                className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                title="Edit"
                                            >
                                                <FaEdit />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(op.id)}
                                                className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                                                title="Delete"
                                            >
                                                <FaTrash />
                                            </button>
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
                title={dialog.title}
                message={dialog.message}
                type={dialog.type}
                onClose={() => setDialog({ ...dialog, isOpen: false })}
            />
        </div>
    );
}
