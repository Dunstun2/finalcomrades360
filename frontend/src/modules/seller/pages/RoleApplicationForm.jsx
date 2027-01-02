import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { FaUserGraduate, FaUserTie, FaIdCard, FaUpload, FaArrowLeft, FaSave, FaSpinner, FaUsers, FaFilePdf, FaFileWord, FaFileImage, FaFile, FaTrash, FaPaperclip, FaFileContract, FaDownload } from 'react-icons/fa';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/shared/services/api';
import { resolveImageUrl } from '@/utils/imageUtils';
import SystemFeedbackModal from '@/shared/components/SystemFeedbackModal';
import { formatKenyanPhoneInput, validateKenyanPhone, PHONE_VALIDATION_ERROR } from '@/utils/validation';
import { usePhoneVerification, GlobalPhoneVerifierModal } from '@/shared/components/GlobalPhoneVerifier';

// List of Kenyan universities and colleges
const KENYAN_INSTITUTIONS = [
  'Kenyatta University',
  'Jomo Kenyatta University of Agriculture and Technology (JKUAT)',
  'University of Nairobi',
  'Moi University',
  'Egerton University',
  'Maseno University',
  'Technical University of Kenya',
  'Technical University of Mombasa',
  'Dedan Kimathi University of Technology',
  'Masinde Muliro University of Science and Technology',
  'University of Eldoret',
  'Kisii University',
  'Pwani University',
  'Chuka University',
  'Karatina University',
  'Maasai Mara University',
  'Multimedia University of Kenya',
  'South Eastern Kenya University',
  'University of Kabianga',
  'Laikipia University',
  'Meru University of Science and Technology',
  'Kirinyaga University',
  'Other (Please specify)'
];

const ROLE_OPTIONS = [
  'Seller',
  'Marketer',
  'Delivery Agent',
  'Service Provider'
];

export default function RoleApplicationForm() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { role: roleParam } = useParams();

  // Format any role param or passed job opening role cleanly (supports standard, admin-created, and custom roles)
  const getInitialRole = () => {
    const rawRole = location.state?.jobOpening?.role || roleParam;
    if (!rawRole) return ROLE_OPTIONS[0];
    const normalized = String(rawRole).trim().toLowerCase().replace(/[-_]+/g, ' ');
    const found = ROLE_OPTIONS.find(opt => opt.toLowerCase() === normalized);
    return found || normalized.replace(/\b\w/g, c => c.toUpperCase());
  };

  const [formData, setFormData] = useState(() => ({
    // Basic Info
    userType: 'student',
    fullName: user?.name || '',
    email: (() => {
      const e = user?.email || '';
      return (e.startsWith('noemail_') || e.includes('@placeholder.local') || e.includes('@comrades360.placeholder')) ? '' : e;
    })(),
    phone: (() => {
      const p = user?.phone || '';
      return (p.startsWith('nophone_') || p.startsWith('placeholder-')) ? '' : p;
    })(),
    // Legacy fields
    studentId: '',
    institution: '',
    otherInstitution: '',
    role: getInitialRole(),
    bio: '',
    referee1Name: '',
    referee1Phone: '',
    referee2Name: '',
    referee2Phone: '',
    // Framework fields - NEW
    currentLocation: '',
    education: '',
    experience: '',
    skills: '',
    availability: '',
    expectedRemuneration: ''
  }));

  const [jobOpeningId, setJobOpeningId] = useState(location.state?.jobId || null);
  const [jobOpeningDetails, setJobOpeningDetails] = useState(location.state?.jobOpening || null);

  const [studentIdFront, setStudentIdFront] = useState(null);
  const [studentIdBack, setStudentIdBack] = useState(null);
  const [cvFile, setCvFile] = useState(null);
  const [uploadingCv, setUploadingCv] = useState(false);
  const [supportingDocuments, setSupportingDocuments] = useState([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [motivationLetter, setMotivationLetter] = useState(null);
  const [uploadingMotivationLetter, setUploadingMotivationLetter] = useState(false);
  const [motivationMethod, setMotivationMethod] = useState('type'); // 'type' or 'upload'

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);
  const [draftId, setDraftId] = useState(null);
  const [showSaveNotification, setShowSaveNotification] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [modalConfig, setModalConfig] = useState({ type: 'success', title: '', description: '', onConfirm: null });

  const { verifyPhones, isOpen, phonesToVerify, handleVerificationComplete } = usePhoneVerification();

  // Fetch active job opening (for linking ID and showing contract download)
  useEffect(() => {
    const fetchJobOpening = async () => {
      if (jobOpeningId && jobOpeningDetails) return;

      try {
        const role = String(formData.role).toLowerCase().replace(/ /g, '_');
        const response = await api.get('/job-openings', { params: { status: 'active', role } });
        if (response.data.success && response.data.data && response.data.data.length > 0) {
          const matched = jobOpeningId
            ? response.data.data.find(j => Number(j.id) === Number(jobOpeningId)) || response.data.data[0]
            : response.data.data[0];
          if (!jobOpeningId) setJobOpeningId(matched.id);
          setJobOpeningDetails(matched);
        }
      } catch (err) {
        console.error('Error fetching job opening:', err);
      }
    };

    fetchJobOpening();
  }, [formData.role, jobOpeningId, jobOpeningDetails]);

  // Load draft on component mount
  useEffect(() => {
    const loadDraft = async () => {
      if (!user?.id) return;

      try {
        const response = await api.get(`/role-applications/draft/${user.id}`);
        if (response.data.success && response.data.data) {
          const draft = response.data.data;
          setDraftId(draft.id);

          if (draft.jobOpeningId) {
            setJobOpeningId(draft.jobOpeningId);
          }

          let refereeData = {
            referee1Name: '', referee1Phone: '', referee2Name: '', referee2Phone: ''
          };

          if (draft.referees && Array.isArray(draft.referees)) {
            if (draft.referees[0]) {
              refereeData.referee1Name = draft.referees[0].name || '';
              refereeData.referee1Phone = draft.referees[0].contact || draft.referees[0].phone || '';
            }
            if (draft.referees[1]) {
              refereeData.referee2Name = draft.referees[1].name || '';
              refereeData.referee2Phone = draft.referees[1].contact || draft.referees[1].phone || '';
            }
          }

          setFormData(prev => ({
            ...prev,
            role: draft.appliedRole ? draft.appliedRole.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : prev.role,
            bio: draft.reason || '',
            studentId: draft.studentId || '',
            institution: draft.university || '',
            ...refereeData
          }));
          setLastSaved(new Date(draft.updatedAt));
        }
      } catch (error) {
        console.log('No existing draft found');
      }
    };

    loadDraft();
    loadDraft();
  }, [user?.id]);

  // Check for existing roles and pending applications on mount
  useEffect(() => {
    const checkExistingStatus = async () => {
      const targetRole = location.state?.jobOpening?.role || roleParam;
      if (!user?.id || !targetRole) return;

      const normalized = String(targetRole).toLowerCase().replace(/[-_]+/g, ' ');
      const found = ROLE_OPTIONS.find(opt => opt.toLowerCase() === normalized);
      const roleLabel = found || normalized.replace(/\b\w/g, c => c.toUpperCase());
      const roleToCheck = String(targetRole).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      const userRoles = (user.roles || ['customer']).map(r =>
        String(r || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
      );

      // 1. Check if user already holds the role
      if (userRoles.includes(roleToCheck)) {
        setModalConfig({
          type: 'warning',
          title: 'Role Already Assigned',
          description: `You already have the ${roleLabel} role and cannot apply for it again.`,
          onConfirm: () => navigate(-1)
        });
        setShowModal(true);
        return;
      }

      // 2. Check if user has a pending application for this role
      try {
        const response = await api.get(`/role-applications/user/${user.id}`);
        if (response.data.success && response.data.data) {
          const hasPending = response.data.data.some(
            app => app.appliedRole === roleToCheck && app.status === 'pending'
          );

          if (hasPending) {
            setModalConfig({
              type: 'warning',
              title: 'Application Pending',
              description: `You already have a pending application for the ${roleLabel} role. Please wait for our team to review it.`,
              onConfirm: () => navigate(-1)
            });
            setShowModal(true);
          }
        }
      } catch (err) {
        console.error('Error checking application status:', err);
      }
    };

    checkExistingStatus();
  }, [user?.id, roleParam, location.state?.jobOpening?.role, navigate]);

  // Use a ref to track the last saved state to avoid redundant saves and loops
  const lastSavedDataRef = useRef(null);

  // Autosave function (only for logged-in users)
  const saveDraft = useCallback(async (formDataToSave = formData, files = { studentIdFront, studentIdBack }) => {
    if (!user?.id || isSaving) return;

    // Check if anything actually changed since last save
    const currentDataString = JSON.stringify({
      ...formDataToSave,
      ...formDataToSave,
      studentIdFront: files.studentIdFront?.name,
      studentIdBack: files.studentIdBack?.name
    });

    if (lastSavedDataRef.current === currentDataString) {
      console.log('Autosave: No changes detected, skipping save.');
      return;
    }

    lastSavedDataRef.current = currentDataString; // Update ref BEFORE save to prevent race conditions

    setIsSaving(true);
    try {
      const formDataToSend = new FormData();

      // Add user data
      formDataToSend.append('userId', user.id);
      formDataToSend.append('appliedRole', String(formDataToSave.role).toLowerCase().replace(/ /g, '_'));

      if (jobOpeningId) {
        formDataToSend.append('jobOpeningId', jobOpeningId);
      }

      if (formDataToSave.bio) {
        formDataToSend.append('reason', formDataToSave.bio);
      }

      const referees = [
        { name: formDataToSave.referee1Name, contact: formDataToSave.referee1Phone },
        { name: formDataToSave.referee2Name, contact: formDataToSave.referee2Phone }
      ];
      formDataToSend.append('referees', JSON.stringify(referees));

      if (formDataToSave.userType === 'student') {
        if (formDataToSave.studentId) {
          formDataToSend.append('studentId', formDataToSave.studentId);
        }
        if (formDataToSave.institution && formDataToSave.institution !== '') {
          const university = formDataToSave.institution === 'Other (Please specify)'
            ? formDataToSave.otherInstitution
            : formDataToSave.institution;
          if (university) {
            formDataToSend.append('university', university);
          }
        }
        if (files.studentIdFront) formDataToSend.append('studentIdFront', files.studentIdFront);
        if (files.studentIdBack) formDataToSend.append('studentIdBack', files.studentIdBack);
      }



      const response = await api.post('/role-applications/draft', formDataToSend);

      if (response.data.success) {
        setDraftId(response.data.data.id);
        setLastSaved(new Date());

        setShowSaveNotification(true);
        setTimeout(() => setShowSaveNotification(false), 2000);
      }
    } catch (error) {
      console.error('Error saving draft:', error);
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, formData, studentIdFront, studentIdBack, isSaving]);

  // Helper for image compression
  const compressImage = (file) => {
    return new Promise((resolve) => {
      // Skip compression for non-images
      if (!file.type.startsWith('image/')) {
        return resolve(file);
      }

      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          // Max dimensions
          const MAX_WIDTH = 1200;
          const MAX_HEIGHT = 1200;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          // Compress to JPEG with 0.7 quality
          canvas.toBlob(
            (blob) => {
              const compressedFile = new File([blob], file.name, {
                type: 'image/jpeg',
                lastModified: Date.now(),
              });
              console.log(`Compressed: ${file.name} from ${(file.size / 1024 / 1024).toFixed(2)}MB to ${(compressedFile.size / 1024 / 1024).toFixed(2)}MB`);
              resolve(compressedFile);
            },
            'image/jpeg',
            0.7
          );
        };
      };
    });
  };

  // Debounced autosave (only for logged-in users)
  useEffect(() => {
    if (!user?.id) return;
    const timeoutId = setTimeout(() => {
      const hasContent = formData.bio || formData.studentId || formData.institution ||
        formData.referee1Name || formData.referee2Name ||
        studentIdFront || studentIdBack;
      if (hasContent) {
        saveDraft();
      }
    }, 3000);

    return () => clearTimeout(timeoutId);
  }, [formData, studentIdFront, studentIdBack, saveDraft]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleFileChange = async (e, type) => {
    const file = e.target.files[0];
    console.log(`File selection triggered for: ${type}`, file ? { name: file.name, size: file.size, type: file.type } : 'No file');

    if (file) {
      setError('');
      try {
        let fileToUse = file;

        // Show "Compressing..." state if it's an image
        if (file.type.startsWith('image/')) {
          console.log(`Starting compression for ${file.name}...`);
          fileToUse = await compressImage(file);
        }

        if (fileToUse.size > 5 * 1024 * 1024) {
          setError(`File ${fileToUse.name} is too large (${(fileToUse.size / 1024 / 1024).toFixed(2)}MB). Max 5MB.`);
          console.error('File size exceeded limit after compression attempt');
          return;
        }

        switch (type) {

          case 'studentFront': setStudentIdFront(fileToUse); break;
          case 'studentBack': setStudentIdBack(fileToUse); break;
          default: break;
        }
      } catch (err) {
        console.error('Error processing file:', err);
        setError('Failed to process file. Please try again.');
      }
    }
  };

  const handleSupportingDocUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('Document size must be less than 10MB');
      return;
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
      'image/jpg'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Only PDF, DOC, DOCX, and image files are allowed');
      return;
    }

    setUploadingDoc(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('document', file);

      const res = await api.post('/upload/supporting-document', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success && res.data?.documentUrl) {
        setSupportingDocuments(prev => [
          ...prev,
          {
            name: file.name,
            url: res.data.documentUrl,
            uploadedAt: new Date().toISOString()
          }
        ]);
      }
    } catch (err) {
      console.error('Document upload failed:', err);
      setError('Failed to upload document. Please try again.');
    } finally {
      setUploadingDoc(false);
      e.target.value = ''; // Reset input
    }
  };

  const removeDocument = (index) => {
    setSupportingDocuments(prev => prev.filter((_, i) => i !== index));
  };

  const handleCvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('CV must be less than 5MB');
      return;
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Only PDF, DOC, and DOCX files are allowed for CV');
      return;
    }

    setUploadingCv(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('document', file);

      const res = await api.post('/upload/cv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success && res.data?.cvUrl) {
        setCvFile({
          name: file.name,
          url: res.data.cvUrl
        });
      }
    } catch (err) {
      console.error('CV upload failed:', err);
      setError('Failed to upload CV. Please try again.');
    } finally {
      setUploadingCv(false);
      e.target.value = '';
    }
  };

  const handleMotivationLetterUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Motivation letter must be less than 5MB');
      return;
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Only PDF, DOC, and DOCX files are allowed for motivation letter');
      return;
    }

    setUploadingMotivationLetter(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('document', file);

      const res = await api.post('/upload/motivation-letter', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success && res.data?.documentUrl) {
        setMotivationLetter({
          name: file.name,
          url: res.data.documentUrl,
          uploadedAt: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error('Motivation letter upload failed:', err);
      setError('Failed to upload motivation letter. Please try again.');
    } finally {
      setUploadingMotivationLetter(false);
      e.target.value = ''; // Reset input
    }
  };

  const removeMotivationLetter = () => {
    setMotivationLetter(null);
  };

  const getDocumentIcon = (filename) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return <FaFilePdf className="text-red-500" />;
    if (ext === 'doc' || ext === 'docx') return <FaFileWord className="text-blue-500" />;
    if (['jpg', 'jpeg', 'png'].includes(ext)) return <FaFileImage className="text-green-500" />;
    return <FaFile className="text-gray-500" />;
  };

  const handleManualSave = () => {
    saveDraft();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validation
    if (!formData.fullName || !formData.email || !formData.phone) {
      setError('Please fill in all required fields');
      return;
    }

    // Check motivation: either typed (min 50 chars) or uploaded letter
    if (!motivationLetter && (!formData.bio || formData.bio.length < 50)) {
      setError('Please either type your motivation (min 50 characters) or upload a motivation letter');
      return;
    }

    const r1Phone = formData.referee1Phone.trim();
    const r2Phone = formData.referee2Phone.trim();

    if (!formData.referee1Name || !r1Phone || !formData.referee2Name || !r2Phone) {
      setError('Please provide details for two referees');
      return;
    }

    if (!validateKenyanPhone(formData.phone)) {
      setError(`Your Phone: ${PHONE_VALIDATION_ERROR}`);
      return;
    }

    if (!validateKenyanPhone(r1Phone) || !validateKenyanPhone(r2Phone)) {
      setError(`Referees: ${PHONE_VALIDATION_ERROR}`);
      return;
    }

    if (formData.userType === 'student') {
      if (!formData.studentId || !formData.institution) {
        setError('Please provide your student details');
        return;
      }
      if (!studentIdFront || !studentIdBack) {
        setError('Please upload your student ID documents');
        return;
      }
    }

    // VERIFY applicant's phone only — not referees
    const isVerified = await verifyPhones(formData.phone, formData.email);
    if (!isVerified) return; // User cancelled OTP modal

    try {
      setIsSubmitting(true);

      const formDataToSend = new FormData();

      if (user?.id) {
        // Authenticated submission
        formDataToSend.append('userId', user.id);
        formDataToSend.append('appliedRole', String(formData.role).toLowerCase().replace(/ /g, '_'));
        formDataToSend.append('reason', formData.bio);

        if (jobOpeningId) formDataToSend.append('jobOpeningId', jobOpeningId);

        // Framework fields - Personal Information
        formDataToSend.append('fullName', formData.fullName);
        formDataToSend.append('phoneNumber', formData.phone);
        formDataToSend.append('emailAddress', formData.email);
        if (formData.currentLocation) formDataToSend.append('currentLocation', formData.currentLocation);

        // Framework fields - Qualifications
        if (formData.education) formDataToSend.append('education', formData.education);
        if (formData.experience) formDataToSend.append('experience', formData.experience);
        if (formData.skills) formDataToSend.append('skills', formData.skills);

        // Framework fields - Expectations
        if (formData.availability) formDataToSend.append('availability', formData.availability);
        if (formData.expectedRemuneration) formDataToSend.append('expectedRemuneration', formData.expectedRemuneration);

        // References
        const referees = [
          { name: formData.referee1Name, contact: formData.referee1Phone },
          { name: formData.referee2Name, contact: formData.referee2Phone }
        ];
        formDataToSend.append('referees', JSON.stringify(referees));

        // Legacy student fields
        if (formData.userType === 'student') {
          formDataToSend.append('studentId', formData.studentId);
          formDataToSend.append('university', formData.institution === 'Other (Please specify)' ? formData.otherInstitution : formData.institution);
          formDataToSend.append('studentIdFront', studentIdFront);
          formDataToSend.append('studentIdBack', studentIdBack);
        }

        // Documents
        if (supportingDocuments.length > 0) {
          formDataToSend.append('supportingDocuments', JSON.stringify(supportingDocuments));
        }
        if (motivationLetter) {
          formDataToSend.append('motivationLetterUrl', motivationLetter.url);
        }
        if (cvFile) {
          formDataToSend.append('cvUrl', cvFile.url);
        }

        const response = await api.post('/role-applications', formDataToSend);
        if (response.data.success) {
          setModalConfig({
            type: 'success',
            title: 'Application Submitted!',
            description: `Thank you for applying to become a ${formData.role}. We've received your application and our team will review it within 48 hours.`,
            onConfirm: () => navigate('/'),
            confirmLabel: 'Return to Home'
          });
          setShowModal(true);
          setSuccess(true);
        } else {
          throw new Error(response.data.message || 'Failed to submit application');
        }
      } else {
        // Guest submission (no account)
        formDataToSend.append('guestName', formData.fullName);
        formDataToSend.append('guestEmail', formData.email);
        formDataToSend.append('guestPhone', formData.phone);
        formDataToSend.append('appliedRole', String(formData.role).toLowerCase().replace(/ /g, '_'));
        formDataToSend.append('reason', formData.bio);

        if (jobOpeningId) formDataToSend.append('jobOpeningId', jobOpeningId);

        // Framework fields - Personal Information
        formDataToSend.append('fullName', formData.fullName);
        formDataToSend.append('phoneNumber', formData.phone);
        formDataToSend.append('emailAddress', formData.email);
        if (formData.currentLocation) formDataToSend.append('currentLocation', formData.currentLocation);

        // Framework fields - Qualifications
        if (formData.education) formDataToSend.append('education', formData.education);
        if (formData.experience) formDataToSend.append('experience', formData.experience);
        if (formData.skills) formDataToSend.append('skills', formData.skills);

        // Framework fields - Expectations
        if (formData.availability) formDataToSend.append('availability', formData.availability);
        if (formData.expectedRemuneration) formDataToSend.append('expectedRemuneration', formData.expectedRemuneration);

        // References
        const referees = [
          { name: formData.referee1Name, contact: formData.referee1Phone },
          { name: formData.referee2Name, contact: formData.referee2Phone }
        ];
        formDataToSend.append('referees', JSON.stringify(referees));

        // Legacy student fields
        if (formData.userType === 'student') {
          formDataToSend.append('studentId', formData.studentId);
          formDataToSend.append('university', formData.institution === 'Other (Please specify)' ? formData.otherInstitution : formData.institution);
          if (studentIdFront) formDataToSend.append('studentIdFront', studentIdFront);
          if (studentIdBack) formDataToSend.append('studentIdBack', studentIdBack);
        }

        // Documents
        if (supportingDocuments.length > 0) {
          formDataToSend.append('supportingDocuments', JSON.stringify(supportingDocuments));
        }
        if (motivationLetter) {
          formDataToSend.append('motivationLetterUrl', motivationLetter.url);
        }
        if (cvFile) {
          formDataToSend.append('cvUrl', cvFile.url);
        }

        const response = await api.post('/role-applications/guest', formDataToSend);
        if (response.data.success) {
          setModalConfig({
            type: 'success',
            title: 'Application Submitted!',
            description: `Thank you for applying to become a ${formData.role}! Our team will review your application within 48 hours and reach out to you via email or phone.`,
            onConfirm: () => navigate('/'),
            confirmLabel: 'Return to Home'
          });
          setShowModal(true);
          setSuccess(true);
        } else {
          throw new Error(response.data.message || 'Failed to submit application');
        }
      }
    } catch (err) {
      console.error('Submission error details:', err.response?.data);
      const errorMessage = err.response?.data?.message || err.message || 'Failed to submit application. Please try again.';
      setModalConfig({
        type: 'error',
        title: 'Submission Failed',
        description: errorMessage,
        onConfirm: null
      });
      setShowModal(true);
      setError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      {showSaveNotification && (
        <div className="fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded-md shadow-lg z-50 flex items-center animate-bounce">
          <FaSave className="mr-2" />
          Draft saved
        </div>
      )}

      <div className="max-w-3xl mx-auto">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center text-blue-600 hover:text-blue-800 mb-6"
        >
          <FaArrowLeft className="mr-2" /> Back
        </button>

        <div className="bg-white shadow-lg rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-blue-600 flex justify-between items-center text-white">
            <h2 className="text-2xl font-bold">Apply for {formData.role}</h2>
            <button
              type="button"
              onClick={handleManualSave}
              disabled={isSaving}
              className="flex items-center px-4 py-2 text-sm bg-white text-blue-600 font-bold rounded-lg hover:bg-blue-50 transition-colors"
            >
              <FaSave className="mr-2" /> {isSaving ? 'Saving...' : 'Save Draft'}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-8">
            {error && <div className="p-4 bg-red-100 border-l-4 border-red-500 text-red-700 rounded-md font-medium">{error}</div>}

            {jobOpeningDetails?.contractDocumentUrl && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <FaFileContract />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-blue-950 truncate">
                      {jobOpeningDetails.contractDocumentName || `${jobOpeningDetails.title || formData.role} Contract Document`}
                    </p>
                    <p className="text-xs text-blue-700">
                      Download and review the contract / terms for this role before submitting your application.
                    </p>
                  </div>
                </div>
                <a
                  href={resolveImageUrl(jobOpeningDetails.contractDocumentUrl)}
                  download={jobOpeningDetails.contractDocumentName || 'Role-Contract-Document'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
                >
                  <FaDownload /> Download Contract
                </a>
              </div>
            )}

            {/* Applicant Type Selection */}
            <div className="space-y-4">
              <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">I am a:</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, userType: 'student' }))}
                  className={`p-5 border-2 rounded-xl flex items-center justify-center space-x-3 transition-all ${formData.userType === 'student' ? 'border-blue-600 bg-blue-50 text-blue-700 font-bold' : 'border-gray-200 text-gray-500 hover:border-blue-300'}`}
                >
                  <FaUserGraduate className="text-2xl" />
                  <span>Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, userType: 'non-student' }))}
                  className={`p-5 border-2 rounded-xl flex items-center justify-center space-x-3 transition-all ${formData.userType === 'non-student' ? 'border-blue-600 bg-blue-50 text-blue-700 font-bold' : 'border-gray-200 text-gray-500 hover:border-blue-300'}`}
                >
                  <FaUserTie className="text-2xl" />
                  <span>Non Student</span>
                </button>
              </div>
            </div>

            {/* Core Info */}
            <div className="space-y-4">
              <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">Personal Details</label>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                placeholder="Full Legal Name"
                className="w-full border-2 p-4 rounded-xl focus:border-blue-500 outline-none transition-all"
                disabled={!!user?.name}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="Email Address"
                  className="w-full border-2 p-4 rounded-xl focus:border-blue-500 outline-none transition-all"
                  disabled={!!(user?.email && !user.email.startsWith('noemail_') && !user.email.includes('@placeholder.local'))}
                />
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                  maxLength={13}
                  placeholder="Phone Number (e.g. 0712345678)"
                  className="w-full border-2 p-4 rounded-xl focus:border-blue-500 outline-none transition-all"
                  disabled={!!(user?.phone && !user.phone.startsWith('nophone_') && !user.phone.startsWith('placeholder-'))}
                />
              </div>
              {/* NEW: Current Location */}
              <input
                type="text"
                name="currentLocation"
                value={formData.currentLocation}
                onChange={handleChange}
                placeholder="Current Location (e.g. Nairobi, Kenya)"
                className="w-full border-2 p-4 rounded-xl focus:border-blue-500 outline-none transition-all"
              />
            </div>

            {/* NEW: Qualifications Section */}
            <div className="space-y-4 p-6 bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl border-2 border-dashed border-purple-200">
              <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">Qualifications & Experience</label>

              {/* Education Level */}
              <div>
                <label className="block text-xs font-semibold mb-2 text-gray-600 uppercase">Highest Education Level</label>
                <select
                  name="education"
                  value={formData.education}
                  onChange={handleChange}
                  className="w-full border-2 p-4 rounded-xl focus:border-purple-500 outline-none transition-all bg-white"
                >
                  <option value="">Select your highest qualification</option>
                  <option value="kcse">KCSE Certificate</option>
                  <option value="certificate">Certificate</option>
                  <option value="diploma">Diploma</option>
                  <option value="bachelors">Bachelor's Degree</option>
                  <option value="masters">Master's Degree</option>
                  <option value="phd">PhD</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* Previous Experience */}
              <div>
                <label className="block text-xs font-semibold mb-2 text-gray-600 uppercase">Previous Experience</label>
                <textarea
                  name="experience"
                  value={formData.experience}
                  onChange={handleChange}
                  placeholder="Describe any relevant work experience or volunteer work..."
                  className="w-full border-2 p-4 rounded-xl focus:border-purple-500 outline-none transition-all h-24 bg-white resize-none"
                />
              </div>

              {/* Skills */}
              <div>
                <label className="block text-xs font-semibold mb-2 text-gray-600 uppercase">Relevant Skills</label>
                <textarea
                  name="skills"
                  value={formData.skills}
                  onChange={handleChange}
                  placeholder="List your relevant skills (e.g., Communication, Time Management, Computer Skills, Customer Service...)"
                  className="w-full border-2 p-4 rounded-xl focus:border-purple-500 outline-none transition-all h-24 bg-white resize-none"
                />
              </div>
            </div>

            {/* Student Specifics */}
            {formData.userType === 'student' && (
              <div className="space-y-4 p-6 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">Academic Information</label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input
                    type="text"
                    name="studentId"
                    value={formData.studentId}
                    onChange={handleChange}
                    placeholder="Adm/Student ID"
                    className="w-full border-2 p-4 rounded-xl focus:border-blue-500 bg-white"
                  />
                  <select
                    name="institution"
                    value={formData.institution}
                    onChange={handleChange}
                    className="w-full border-2 p-4 rounded-xl focus:border-blue-500 bg-white"
                  >
                    <option value="">Select University/College</option>
                    {KENYAN_INSTITUTIONS.map(inst => <option key={inst} value={inst}>{inst}</option>)}
                  </select>
                </div>
                {formData.institution === 'Other (Please specify)' && (
                  <input
                    type="text"
                    name="otherInstitution"
                    value={formData.otherInstitution}
                    onChange={handleChange}
                    placeholder="Please specify institution name"
                    className="w-full border-2 p-4 rounded-xl focus:border-blue-500 bg-white"
                  />
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                  <div>
                    <label className="block text-xs font-bold mb-2 text-gray-500 uppercase">Student ID (Front)</label>
                    <div className="relative border-2 border-blue-200 rounded-xl p-4 bg-white hover:bg-blue-50 transition-colors text-center cursor-pointer">
                      <FaUpload className="mx-auto text-blue-400 mb-2" />
                      <span className="text-sm font-medium text-gray-600 truncate block">
                        {studentIdFront ? studentIdFront.name : 'Choose File'}
                      </span>
                      <input type="file" onChange={(e) => handleFileChange(e, 'studentFront')} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*,.pdf,.doc,.docx" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-2 text-gray-500 uppercase">Student ID (Back)</label>
                    <div className="relative border-2 border-blue-200 rounded-xl p-4 bg-white hover:bg-blue-50 transition-colors text-center cursor-pointer">
                      <FaUpload className="mx-auto text-blue-400 mb-2" />
                      <span className="text-sm font-medium text-gray-600 truncate block">
                        {studentIdBack ? studentIdBack.name : 'Choose File'}
                      </span>
                      <input type="file" onChange={(e) => handleFileChange(e, 'studentBack')} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*,.pdf,.doc,.docx" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Motivation */}
            <div className="space-y-4 pt-4 border-t-2 border-gray-100">
              <div className="flex items-center justify-between">
                <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">
                  Your Motivation <span className="text-red-500">*</span>
                </label>
              </div>

              {/* Toggle between Type and Upload */}
              <div className="flex gap-3 mb-4">
                <button
                  type="button"
                  onClick={() => setMotivationMethod('type')}
                  className={`flex-1 px-4 py-2 rounded-lg font-semibold text-sm transition-all ${motivationMethod === 'type'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                >
                  Type Here
                </button>
                <button
                  type="button"
                  onClick={() => setMotivationMethod('upload')}
                  className={`flex-1 px-4 py-2 rounded-lg font-semibold text-sm transition-all ${motivationMethod === 'upload'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                >
                  Upload Letter
                </button>
              </div>

              {/* Type Motivation */}
              {motivationMethod === 'type' && (
                <div>
                  <textarea
                    name="bio"
                    value={formData.bio}
                    onChange={handleChange}
                    rows={5}
                    placeholder="Briefly describe your experience and why you're interested in this role..."
                    className="w-full border-2 p-4 rounded-xl focus:border-blue-500 outline-none transition-all"
                    disabled={motivationLetter !== null}
                  />
                  <div className="flex justify-between items-center mt-2">
                    <p className="text-xs text-gray-400">{formData.bio.length} characters (Min 50)</p>
                    {motivationLetter && (
                      <p className="text-xs text-green-600 font-semibold">âœ“ Motivation letter uploaded</p>
                    )}
                  </div>
                </div>
              )}

              {/* Upload Motivation Letter */}
              {motivationMethod === 'upload' && (
                <div className="space-y-3">
                  {!motivationLetter ? (
                    <div>
                      <label className="flex items-center justify-center gap-3 px-6 py-8 bg-gradient-to-br from-purple-50 to-blue-50 border-2 border-dashed border-purple-300 rounded-xl hover:from-purple-100 hover:to-blue-100 transition-all cursor-pointer">
                        <FaUpload className="text-purple-600 text-xl" />
                        <div className="text-center">
                          <span className="text-sm font-semibold text-purple-700 block">
                            {uploadingMotivationLetter ? 'Uploading...' : 'Upload Motivation Letter'}
                          </span>
                          <span className="text-xs text-gray-500 mt-1 block">PDF, DOC, DOCX â€¢ Max 5MB</span>
                        </div>
                        <input
                          type="file"
                          onChange={handleMotivationLetterUpload}
                          disabled={uploadingMotivationLetter}
                          className="hidden"
                          accept=".pdf,.doc,.docx"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="p-4 bg-green-50 border-2 border-green-200 rounded-xl">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          {getDocumentIcon(motivationLetter.name)}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-green-900 truncate">{motivationLetter.name}</p>
                            <p className="text-xs text-green-600">
                              Uploaded {new Date(motivationLetter.uploadedAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={removeMotivationLetter}
                          className="p-2 text-red-500 hover:bg-red-100 rounded-lg transition-colors flex-shrink-0"
                          title="Remove letter"
                        >
                          <FaTrash />
                        </button>
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-gray-500 italic text-center">
                    ðŸ’¡ Tip: A well-written motivation letter can help your application stand out!
                  </p>
                </div>
              )}
            </div>

            {/* NEW: CV Upload Section */}
            <div className="space-y-4 pt-4 border-t-2 border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">
                    Curriculum Vitae (CV) <span className="text-gray-400 text-xs">(Optional but Recommended)</span>
                  </label>
                  <p className="text-xs text-gray-500 mt-1">Upload your CV to give us a better understanding of your background</p>
                </div>
              </div>

              {!cvFile ? (
                <div>
                  <label className="flex items-center justify-center gap-3 px-6 py-8 bg-gradient-to-br from-green-50 to-teal-50 border-2 border-dashed border-green-300 rounded-xl hover:from-green-100 hover:to-teal-100 transition-all cursor-pointer">
                    <FaUpload className="text-green-600 text-2xl" />
                    <div className="text-center">
                      <span className="text-sm font-semibold text-green-700 block">
                        {uploadingCv ? 'Uploading CV...' : 'Upload Your CV'}
                      </span>
                      <span className="text-xs text-gray-500 mt-1 block">PDF, DOC, DOCX â€¢ Max 5MB</span>
                    </div>
                    <input
                      type="file"
                      onChange={handleCvUpload}
                      disabled={uploadingCv}
                      className="hidden"
                      accept=".pdf,.doc,.docx"
                    />
                  </label>
                </div>
              ) : (
                <div className="p-4 bg-white border-2 border-green-300 rounded-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {getDocumentIcon(cvFile.name)}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-green-900 truncate">{cvFile.name}</p>
                        <p className="text-xs text-green-600">CV Uploaded Successfully</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCvFile(null)}
                      className="p-2 text-red-500 hover:bg-red-100 rounded-lg transition-colors flex-shrink-0"
                      title="Remove CV"
                    >
                      <FaTrash className="text-sm" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* NEW: Expectations Section */}
            <div className="space-y-4 p-6 bg-gradient-to-br from-yellow-50 to-orange-50 rounded-2xl border-2 border-dashed border-yellow-200">
              <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">Your Expectations</label>

              {/* Availability */}
              <div>
                <label className="block text-xs font-semibold mb-2 text-gray-600 uppercase">When can you start?</label>
                <input
                  type="text"
                  name="availability"
                  value={formData.availability}
                  onChange={handleChange}
                  placeholder="e.g., Immediately, After 2 weeks, After exams (June 2027)"
                  className="w-full border-2 p-4 rounded-xl focus:border-yellow-500 outline-none transition-all bg-white"
                />
              </div>

              {/* Expected Remuneration */}
              <div>
                <label className="block text-xs font-semibold mb-2 text-gray-600 uppercase">Expected Remuneration / Payment</label>
                <input
                  type="text"
                  name="expectedRemuneration"
                  value={formData.expectedRemuneration}
                  onChange={handleChange}
                  placeholder="e.g., KSh 50 per delivery, KSh 25,000/month, 10% commission"
                  className="w-full border-2 p-4 rounded-xl focus:border-yellow-500 outline-none transition-all bg-white"
                />
                <p className="text-xs text-gray-500 mt-2 italic">
                  ðŸ’¡ Tip: Be realistic and consider market rates for similar positions
                </p>
              </div>
            </div>

            {/* Referees */}
            <div className="space-y-6 pt-4 border-t-2 border-gray-100">
              <div className="flex items-center space-x-2">
                <FaUsers className="text-blue-600" />
                <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">Required Referees (2)</label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Referee 1</label>
                  <input
                    type="text"
                    name="referee1Name"
                    value={formData.referee1Name}
                    onChange={handleChange}
                    placeholder="Name"
                    className="w-full border-2 p-3 rounded-lg focus:border-blue-500"
                  />
                  <input
                    type="tel"
                    name="referee1Phone"
                    value={formData.referee1Phone}
                    onChange={handleChange}
                    onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                    maxLength={13}
                    placeholder="e.g. 0712345678"
                    className="w-full border-2 p-3 rounded-lg focus:border-blue-500"
                  />
                </div>
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Referee 2</label>
                  <input
                    type="text"
                    name="referee2Name"
                    value={formData.referee2Name}
                    onChange={handleChange}
                    placeholder="Name"
                    className="w-full border-2 p-3 rounded-lg focus:border-blue-500"
                  />
                  <input
                    type="tel"
                    name="referee2Phone"
                    value={formData.referee2Phone}
                    onChange={handleChange}
                    onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                    maxLength={13}
                    placeholder="e.g. 0712345678"
                    className="w-full border-2 p-3 rounded-lg focus:border-blue-500"
                  />
                </div>
              </div>
            </div>



            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-blue-600 text-white py-5 rounded-2xl font-black text-xl hover:bg-blue-700 shadow-xl shadow-blue-200 transition-all disabled:opacity-50 disabled:shadow-none flex items-center justify-center space-x-3"
            >
              {isSubmitting ? (
                <>
                  <FaSpinner className="animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <span>Submit Application</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <SystemFeedbackModal
        open={showModal}
        onOpenChange={(open) => {
          setShowModal(open);
          // If closing a success modal, navigate home automatically
          if (!open && modalConfig.type === 'success') {
            navigate('/');
          }
        }}
        type={modalConfig.type}
        title={modalConfig.title}
        description={modalConfig.description}
        onConfirm={modalConfig.onConfirm}
        confirmLabel={modalConfig.confirmLabel}
      />

      <GlobalPhoneVerifierModal
        isOpen={isOpen}
        phonesToVerify={phonesToVerify}
        onComplete={handleVerificationComplete}
      />
    </div>
  );
}
