import React, { useEffect, useState } from 'react';
import {
  FaStore, FaBullhorn, FaTruck, FaTools, FaArrowRight,
  FaClock, FaCheckCircle, FaTimes, FaMapMarkerAlt,
  FaBriefcase, FaMoneyBillWave, FaGift, FaUserTie,
  FaClipboardList, FaGraduationCap, FaStar, FaCalendarAlt,
  FaListUl, FaInfoCircle, FaFileContract, FaDownload
} from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { jobOpeningApi } from '@/shared/services/api';
import SystemFeedbackModal from '@/shared/components/SystemFeedbackModal';
import AlertDialog from '@/shared/components/AlertDialog';
import { resolveImageUrl } from '@/utils/imageUtils';

// ─── helpers ────────────────────────────────────────────────────────────────
const parseList = (text) => {
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed.filter(Boolean);
  } catch { /* not JSON */ }
  return text.split('\n').map(s => s.trim().replace(/^[-•]\s*/, '')).filter(Boolean);
};

const formatExperienceLabel = (val) => {
  if (!val) return '';
  const map = {
    not_required: 'Not Required',
    '0-1_years': '0–1 years',
    '1-3_years': '1–3 years',
    '3+_years': '3+ years'
  };
  return map[val] || val.replace(/_/g, ' ');
};

const formatOptionLabel = (val) => {
  if (!val) return '';
  const map = {
    'full-time': 'Full-time',
    'part-time': 'Part-time',
    flexible: 'Flexible',
    shifts: 'Shifts',
    permanent: 'Permanent',
    contract: 'Contract',
    casual: 'Casual',
    internship: 'Internship',
    commission: 'Commission-based'
  };
  return map[val] || val.replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

const roleColors = {
  seller: { icon: FaStore, bg: 'bg-blue-600', light: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700' },
  marketer: { icon: FaBullhorn, bg: 'bg-purple-600', light: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700' },
  delivery_agent: { icon: FaTruck, bg: 'bg-green-600', light: 'bg-green-50', border: 'border-green-200', text: 'text-green-700' },
  service_provider: { icon: FaTools, bg: 'bg-amber-600', light: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700' },
};
const roleStyle = (role) =>
  roleColors[role] || { icon: FaBriefcase, bg: 'bg-gray-600', light: 'bg-gray-50', border: 'border-gray-200', text: 'text-gray-700' };

// ─── Job Detail Modal ────────────────────────────────────────────────────────
const JobDetailModal = ({ opening, onClose, onApply }) => {
  const style = roleStyle(opening.role);
  const Icon = style.icon;

  const responsibilities = parseList(opening.responsibilities);
  const skillsRequired = parseList(opening.skillsRequired);
  const requirements = parseList(opening.requirements);
  const benefitsList = parseList(opening.benefits);
  const experienceLabel = formatExperienceLabel(opening.experienceRequired);
  const workingHoursLabel = formatOptionLabel(opening.workingHours);
  const employmentTypeLabel = formatOptionLabel(opening.employmentType);

  const Section = ({ icon: SIcon, title, children }) => (
    <div className="mb-5">
      <div className="flex items-center gap-2 mb-2">
        <SIcon className={`${style.text} text-base`} />
        <h4 className="font-semibold text-gray-800 text-sm uppercase tracking-wide">{title}</h4>
      </div>
      {children}
    </div>
  );

  const Tag = ({ label }) => (
    <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${style.light} ${style.text} border ${style.border} mr-2 mb-2`}>
      {label}
    </span>
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl max-h-[95vh] sm:rounded-2xl rounded-t-2xl overflow-hidden flex flex-col shadow-2xl">

        {/* Close button — always visible */}
        <div className="relative h-0">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 z-10 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-colors"
          >
            <FaTimes className="text-gray-600" />
          </button>
        </div>

        {/* Scrollable body — image scrolls with content */}
        <div className="overflow-y-auto flex-1">

          {/* Header image + title overlay */}
          <div className="relative">
            {opening.imageUrl ? (
              <img
                src={resolveImageUrl(opening.imageUrl)}
                alt={opening.title}
                className="w-full h-auto object-contain"
              />
            ) : (
              <div className={`w-full h-44 ${style.light} flex items-center justify-center`}>
                <Icon className={`text-7xl ${style.text} opacity-30`} />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
            <div className="absolute bottom-4 left-4 right-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full ${style.bg} flex items-center justify-center shrink-0`}>
                  <Icon className="text-white text-lg" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-lg leading-tight">{opening.title}</h3>
                  <span className="text-white/80 text-xs capitalize">{opening.role?.replace(/_/g, ' ')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="p-5">

            {/* Quick info pills */}
            <div className="flex flex-wrap gap-2 mb-5">
              {employmentTypeLabel && <Tag label={employmentTypeLabel} />}
              {workingHoursLabel && <Tag label={workingHoursLabel} />}
              {opening.workingLocation && <Tag label={opening.workingLocation} />}
              {experienceLabel && <Tag label={`Experience: ${experienceLabel}`} />}
              {opening.deadline && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-red-50 text-red-600 border border-red-200 mr-2 mb-2">
                  <FaClock className="text-xs" />
                  Deadline: {new Date(opening.deadline).toLocaleDateString()}
                </span>
              )}
              {opening.targetCount > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200 mr-2 mb-2">
                  👥 {opening.targetCount} position{opening.targetCount > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {/* Role name */}
            <div className="mb-5 pb-4 border-b border-gray-100">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Role</p>
              <p className="text-base font-bold text-gray-800 capitalize">{opening.role?.replace(/_/g, ' ')}</p>
            </div>

            {/* Brief Description */}
            {opening.description && (
              <Section icon={FaInfoCircle} title="Brief Description">
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                  {opening.description}
                </p>
              </Section>
            )}

            {/* Detailed Job Description — What the Person Will Be Doing */}
            {opening.jobDescription && opening.jobDescription.trim() !== opening.description?.trim() && (
              <Section icon={FaBriefcase} title="What You Will Be Doing">
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                  {opening.jobDescription}
                </p>
              </Section>
            )}

            {/* Responsibilities */}
            {responsibilities.length > 0 && (
              <Section icon={FaListUl} title="Responsibilities">
                <ul className="space-y-1.5">
                  {responsibilities.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <FaCheckCircle className="text-green-500 mt-0.5 shrink-0 text-xs" />
                      {r}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Requirements */}
            {requirements.length > 0 && (
              <Section icon={FaClipboardList} title="Requirements">
                <ul className="space-y-1.5">
                  {requirements.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <FaCheckCircle className="text-blue-400 mt-0.5 shrink-0 text-xs" />
                      {r}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Work Experience Required */}
            {experienceLabel && (
              <Section icon={FaBriefcase} title="Work Experience Required">
                <div className="bg-gray-50 rounded-lg px-3.5 py-2.5 text-sm font-medium text-gray-800 inline-block border border-gray-200">
                  {experienceLabel}
                </div>
              </Section>
            )}

            {/* Qualifications */}
            {opening.qualifications && (
              <Section icon={FaGraduationCap} title="Qualifications">
                <p className="text-sm text-gray-700 whitespace-pre-line">{opening.qualifications}</p>
              </Section>
            )}

            {/* Skills */}
            {skillsRequired.length > 0 && (
              <Section icon={FaStar} title="Skills Required">
                <div className="flex flex-wrap">
                  {skillsRequired.map((s, i) => (
                    <span key={i} className={`inline-block px-2 py-1 rounded text-xs font-medium ${style.light} ${style.text} border ${style.border} mr-2 mb-2`}>
                      {s}
                    </span>
                  ))}
                </div>
              </Section>
            )}

            {/* Working Arrangements */}
            {(opening.workingLocation || opening.workingHours || opening.employmentType) && (
              <Section icon={FaMapMarkerAlt} title="Working Arrangements">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {opening.workingLocation && (
                    <div className="bg-gray-50 rounded-lg p-3 text-sm">
                      <div className="text-xs text-gray-500 font-medium mb-1">Location</div>
                      <div className="text-gray-800 font-medium">{opening.workingLocation}</div>
                    </div>
                  )}
                  {workingHoursLabel && (
                    <div className="bg-gray-50 rounded-lg p-3 text-sm">
                      <div className="text-xs text-gray-500 font-medium mb-1">Working Hours</div>
                      <div className="text-gray-800 font-medium">{workingHoursLabel}</div>
                    </div>
                  )}
                  {employmentTypeLabel && (
                    <div className="bg-gray-50 rounded-lg p-3 text-sm">
                      <div className="text-xs text-gray-500 font-medium mb-1">Employment Type</div>
                      <div className="text-gray-800 font-medium">{employmentTypeLabel}</div>
                    </div>
                  )}
                </div>
              </Section>
            )}

            {/* Remuneration */}
            {opening.remuneration && (
              <Section icon={FaMoneyBillWave} title="Remuneration">
                <p className="text-sm text-gray-700 whitespace-pre-line">{opening.remuneration}</p>
              </Section>
            )}

            {/* Benefits */}
            {benefitsList.length > 0 && (
              <Section icon={FaGift} title="Benefits">
                <ul className="space-y-1.5">
                  {benefitsList.map((b, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <FaCheckCircle className="text-emerald-500 mt-0.5 shrink-0 text-xs" />
                      {b}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Reports To */}
            {opening.reportingStructure && (
              <Section icon={FaUserTie} title="Reports To">
                <p className="text-sm text-gray-700">{opening.reportingStructure}</p>
              </Section>
            )}

            {/* Selection Process */}
            {opening.selectionProcess && (
              <Section icon={FaCalendarAlt} title="Selection Process">
                <p className="text-sm text-gray-700 whitespace-pre-line">{opening.selectionProcess}</p>
              </Section>
            )}

            {/* How to Apply */}
            {opening.applicationProcedure && (
              <Section icon={FaClipboardList} title="How to Apply">
                <p className="text-sm text-gray-700 whitespace-pre-line">{opening.applicationProcedure}</p>
              </Section>
            )}

            {/* Contract / Agreement Document */}
            {opening.contractDocumentUrl && (
              <Section icon={FaFileContract} title="Contract & Terms Document">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-blue-50 border border-blue-200 rounded-xl">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <FaFileContract />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-blue-950 truncate">
                        {opening.contractDocumentName || 'Role Contract / Terms Document'}
                      </p>
                      <p className="text-xs text-blue-700">
                        Please download and review the contract details before applying.
                      </p>
                    </div>
                  </div>
                  <a
                    href={resolveImageUrl(opening.contractDocumentUrl)}
                    download={opening.contractDocumentName || 'Role-Contract-Document'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
                  >
                    <FaDownload /> Download Contract
                  </a>
                </div>
              </Section>
            )}

          </div>
        </div>

        {/* Sticky footer */}
        <div className="p-4 border-t bg-white flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 border-2 border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors text-sm"
          >
            Close
          </button>
          <button
            onClick={() => onApply(opening)}
            className={`flex-1 py-3 ${style.bg} text-white rounded-xl font-semibold hover:opacity-90 transition-opacity text-sm flex items-center justify-center gap-2`}
          >
            Apply Now <FaArrowRight />
          </button>
        </div>

      </div>
    </div>
  );
};

// ─── Main page ───────────────────────────────────────────────────────────────
export default function WorkWithUs() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [openings, setOpenings] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [selectedOpening, setSelected] = useState(null);
  const [viewedIds, setViewedIds] = useState(new Set());
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'info' });

  useEffect(() => {
    jobOpeningApi.getAll({ status: 'active' })
      .then(res => setOpenings(res.data?.data || []))
      .catch(err => console.error('Failed to fetch job openings:', err))
      .finally(() => setFetching(false));
  }, []);

  const handleApply = (opening) => {
    if (user) {
      const userRoles = user?.roles || [user?.role || 'customer'];
      if (userRoles.includes(opening.role)) {
        setAlertConfig({ isOpen: true, title: 'Already Have Role', message: `You already have the ${opening.role.replace('_', ' ')} role.`, type: 'warning' });
        return;
      }
      if (user.applicationStatus === 'pending' && user.appliedRole === opening.role) {
        setAlertConfig({ isOpen: true, title: 'Application Pending', message: 'You already have a pending application for this role.', type: 'info' });
        return;
      }
    }
    setSelected(null);
    navigate(`/customer/apply/${opening.role.replace(/_/g, '-')}`, {
      state: { jobId: opening.id, jobTitle: opening.title, jobOpening: opening }
    });
  };

  if (fetching) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="md:container md:mx-auto px-0 md:px-4 py-8">

      {/* Header */}
      <div className="text-center mb-12 px-4 md:px-0">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">Work with Comrades360</h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto hidden md:block">
          {openings.length > 0
            ? 'Join our growing community. We are currently looking for new members for the following roles.'
            : "We don't have any active openings at the moment. Please check back later!"}
        </p>
      </div>

      {/* Cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 px-4 md:px-0">
        {openings.map((opening) => {
          const style = roleStyle(opening.role);
          const Icon = style.icon;

          return (
            <div
              key={opening.id}
              className="rounded-xl border-2 border-gray-100 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg flex flex-col bg-white shadow-sm overflow-hidden"
            >
              {/* Cover image */}
              <div className="w-full h-48 overflow-hidden bg-gradient-to-br from-blue-50 to-purple-50 flex items-center justify-center">
                {opening.imageUrl ? (
                  <img src={resolveImageUrl(opening.imageUrl)} alt={opening.title} className="w-full h-full object-cover" />
                ) : (
                  <Icon className={`text-6xl ${style.text} opacity-30`} />
                )}
              </div>

              <div className="p-5 flex flex-col flex-grow">
                {/* Title + deadline */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="text-lg font-bold text-gray-900">{opening.title}</h3>
                  {opening.deadline && (
                    <span className="text-xs text-red-500 flex items-center gap-1 shrink-0">
                      <FaClock /> {new Date(opening.deadline).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {/* Brief description snippet */}
                {opening.description && (
                  <p className="text-sm text-gray-600 line-clamp-2 mb-3">
                    {opening.description}
                  </p>
                )}

                {/* Quick tags */}
                <div className="flex flex-wrap gap-1 mb-4">
                  {opening.employmentType && (
                    <span className="text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full">
                      {formatOptionLabel(opening.employmentType)}
                    </span>
                  )}
                  {opening.experienceRequired && (
                    <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                      Exp: {formatExperienceLabel(opening.experienceRequired)}
                    </span>
                  )}
                  {opening.workingLocation && (
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <FaMapMarkerAlt className="text-xs" />{opening.workingLocation}
                    </span>
                  )}
                  {opening.targetCount > 0 && (
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                      👥 {opening.targetCount} position{opening.targetCount > 1 ? 's' : ''}
                    </span>
                  )}
                  {opening.contractDocumentUrl && (
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                      <FaFileContract className="text-[10px]" /> Contract
                    </span>
                  )}
                </div>

                {/* Buttons */}
                <div className="mt-auto flex gap-2">
                  <button
                    onClick={() => {
                      setViewedIds(prev => new Set(prev).add(opening.id));
                      setSelected(opening);
                    }}
                    className="flex-1 py-2 border-2 border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
                  >
                    View Details
                  </button>
                  <button
                    onClick={() => handleApply(opening)}
                    disabled={!viewedIds.has(opening.id)}
                    title={!viewedIds.has(opening.id) ? 'Please view details first' : ''}
                    className={`flex-1 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1 transition-opacity
                      ${viewedIds.has(opening.id)
                        ? `${style.bg} text-white hover:opacity-90`
                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}
                  >
                    Apply <FaArrowRight className="text-xs" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Why Join section */}
      <div className="mt-16 bg-gray-50 rounded-xl p-8 text-center">
        <h2 className="text-xl font-bold mb-6">Why Join Comrades360?</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
          {['Competitive Commissions', 'Flexible Working Hours', 'Dedicated Support', 'Training & Resources', 'Growing Community', 'Secure Payments'].map((b, i) => (
            <div key={i} className="flex items-center justify-center space-x-2">
              <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-gray-700">{b}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Back to Home */}
      <div className="mt-10 flex justify-center pb-4">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 px-8 py-3 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-700 transition-all shadow-md"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          Back to Home
        </button>
      </div>

      {/* Job detail modal */}
      {selectedOpening && (
        <JobDetailModal
          opening={selectedOpening}
          onClose={() => setSelected(null)}
          onApply={handleApply}
        />
      )}

      <SystemFeedbackModal
        open={showPendingModal}
        onOpenChange={setShowPendingModal}
        type="warning"
        title="Verification Pending"
        description="Your account verification request was received and is being worked on. Please wait for approval before applying."
        confirmLabel="Understood"
        onConfirm={() => setShowPendingModal(false)}
      />

      <AlertDialog
        isOpen={alertConfig.isOpen}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
      />

    </div>
  );
}
