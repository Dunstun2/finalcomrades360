import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Star, Clock, MapPin, Wifi, Users, ArrowRight, ArrowLeft, ChevronDown, Check } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCategories } from '@/contexts/CategoriesContext';
import serviceApi from '@/modules/services/services/serviceApi';
import ServiceCard from '@/modules/services/components/ServiceCard';
import HeroBanner from '@/modules/marketing/components/HeroBanner';
import Footer from '@/shared/components/Footer';
import useHeroPromotions from '@/hooks/useHeroPromotions';
import PageLayout from '@/shared/components/PageLayout';
import MaintenanceOverlay from '@/shared/components/MaintenanceOverlay';

const Services = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const urlSearchQuery = new URLSearchParams(location.search).get('search') || '';
  const { user } = useAuth();
  const { categories } = useCategories();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState(null);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [userLocation, setUserLocation] = useState(() => {
    try {
      const raw = sessionStorage.getItem('user_geo_location');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && Date.now() - parsed.ts < 5 * 60 * 1000 ? { lat: parsed.lat, lng: parsed.lng } : null;
    } catch { return null; }
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const observerSentinel = useRef(null);
  const { heroPromotions, loading: heroLoading } = useHeroPromotions('services');

  const servicesPerPage = 12;

  // --- Granular Maintenance Check ---
  const [maintenanceSettings, setMaintenanceSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('maintenance_settings') || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const handleUpdate = (e) => {
      const data = e.detail || (e.key === 'maintenance_settings' ? JSON.parse(e.newValue || '{}') : null);
      if (data) setMaintenanceSettings(data);
    };
    window.addEventListener('maintenance-settings-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('maintenance-settings-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const userRoles = Array.isArray(user?.roles) ? user.roles : (user?.role ? [user.role] : []);
  const isAdmin = (userRoles.includes('admin') || userRoles.includes('super_admin') || userRoles.includes('superadmin'));
  const isMaintenanceActive = !isAdmin && (maintenanceSettings.enabled || maintenanceSettings.sections?.services?.enabled);

  // Handle URL parameters for subcategory filtering
  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const subcategoryId = urlParams.get('subcategoryId');
    if (subcategoryId) {
      let foundSubcategory = null;
      for (const category of categories) {
        const subcategory = category.subcategories?.find(sub => sub.id === parseInt(subcategoryId));
        if (subcategory) {
          foundSubcategory = subcategory;
          break;
        }
      }
      if (foundSubcategory) setSelectedSubcategory(foundSubcategory);
    }
  }, [location.search, categories]);

  // Fetch approved services when page, subcategory or location changes
  useEffect(() => {
    fetchServices();
  }, [selectedSubcategory, currentPage, userLocation, urlSearchQuery]);

  // Get user location on mount without forcing slow high-accuracy GPS lock
  useEffect(() => {
    if ("geolocation" in navigator && !userLocation) {
      const requestLocation = () => {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const nextGeo = { lat: position.coords.latitude, lng: position.coords.longitude };
            try { sessionStorage.setItem('user_geo_location', JSON.stringify({ ...nextGeo, ts: Date.now() })); } catch {}
            setUserLocation(nextGeo);
          },
          (error) => console.warn('📍 Geolocation tracking failed/denied:', error.message),
          { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 }
        );
      };

      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' })
          .then((result) => {
            if (result.state === 'granted' || result.state === 'prompt') {
              requestLocation();
            }
          })
          .catch(() => requestLocation());
      } else {
        requestLocation();
      }
    }
  }, []);

  const fetchServices = async () => {
    try {
      if (currentPage === 1 && services.length === 0) setLoading(true);
      else if (currentPage > 1) setLoadingMore(true);

      const isMarketingMode = localStorage.getItem('marketing_mode') === 'true';
      const params = {
        status: 'approved',
        limit: servicesPerPage.toString(),
        page: currentPage.toString(),
        search: urlSearchQuery,
        ...(isMarketingMode && { marketing: 'true' })
      };
      if (selectedSubcategory) params.subcategoryId = selectedSubcategory.id;
      if (userLocation) {
        params.userLat = userLocation.lat;
        params.userLng = userLocation.lng;
        params.sortBy = 'distance';
      }

      const response = await serviceApi.getServices(params);
      const fetchedServices = response.services || response || [];
      const pagination = response.pagination || {};

      if (currentPage === 1) setServices(fetchedServices);
      else setServices(prev => [...prev, ...fetchedServices]);

      setTotalCount(pagination.totalServices || pagination.totalCount || fetchedServices.length);
      setTotalPages(pagination.totalPages || Math.ceil((pagination.totalCount || fetchedServices.length) / servicesPerPage));
    } catch (err) {
      console.error('Error fetching services:', err);
      setError('Failed to load services. Please try again.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleSubcategorySelect = (subcategory) => {
    setSelectedSubcategory(subcategory);
    setCurrentPage(1);
    const params = new URLSearchParams(location.search);
    if (subcategory) params.set('subcategoryId', subcategory.id.toString());
    else params.delete('subcategoryId');
    navigate(`${location.pathname}?${params.toString()}`);
  };

  const clearSubcategoryFilter = () => {
    setSelectedSubcategory(null);
    setCurrentPage(1);
    navigate(location.pathname);
  };

  const studentSubcategories = categories.find(cat => cat.name === 'Student Services')?.subcategories || [];

  // Infinite scrolling logic
  useEffect(() => {
    if (loading || loadingMore || currentPage >= totalPages) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore && currentPage < totalPages) {
          setCurrentPage(prev => prev + 1);
        }
      },
      { threshold: 0.1, rootMargin: '1500px' }
    );
    if (observerSentinel.current) observer.observe(observerSentinel.current);
    return () => {
      if (observerSentinel.current) observer.unobserve(observerSentinel.current);
    };
  }, [loading, loadingMore, currentPage, totalPages]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md">
          <div className="flex items-center">
            <div className="text-red-600 mr-3">⚠️</div>
            <div>
              <h3 className="text-lg font-semibold text-red-800">Error Loading Services</h3>
              <p className="text-sm text-red-600 mt-1">{error}</p>
              <button onClick={() => window.location.reload()} className="mt-3 bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700">Try Again</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen">
      <MaintenanceOverlay
        isVisible={isMaintenanceActive}
        message={maintenanceSettings.sections?.services?.message}
      />

      <div className={isMaintenanceActive ? "blur-md pointer-events-none opacity-50 select-none transition-all duration-700" : "transition-all duration-700"}>
        <div className="min-h-screen flex flex-col bg-gray-50 pb-20 px-1.5 sm:px-4">

          <HeroBanner
            title="Browse Services"
            subtitle="Professional services from trusted campus providers"
            promotions={heroPromotions}
            loading={heroLoading}
          />

          {/* Navigation — compact tabs */}
          <div className="flex justify-center mt-2 sm:mt-4 mb-2 sm:mb-4 px-2 sm:px-4 relative z-20">
            <div className="w-full max-w-lg bg-white/90 backdrop-blur-md p-1 sm:p-1.5 rounded-xl shadow-md border border-white/50 flex gap-1">
              <button
                onClick={() => navigate('/')}
                className="flex-1 flex items-center justify-center px-2 sm:px-6 py-2 sm:py-3 rounded-lg text-xs sm:text-sm font-bold transition-all duration-300 text-gray-500 hover:bg-blue-50 hover:text-blue-600"
              >
                <ArrowLeft className="h-3 w-3 sm:h-4 sm:w-4 mr-1" /> Home
              </button>
              <button
                onClick={() => navigate('/services')}
                className="flex-1 flex items-center justify-center px-2 sm:px-6 py-2 sm:py-3 rounded-lg text-xs sm:text-sm font-bold transition-all duration-300 bg-purple-600 text-white shadow-md"
              >
                🛠️ <span className="ml-1">Services</span>
              </button>
            </div>
          </div>

          {/* Subcategory Filter */}
          {/* Mobile: "Our Services" pill left + Category dropdown right */}
          <div className="md:hidden mt-2 mb-4 px-2 sm:px-0 flex items-center gap-2">
            {/* Our Services pill — click to clear subcategory filter */}
            <button
              type="button"
              onClick={() => handleSubcategorySelect(null)}
              className={`flex-shrink-0 flex items-center gap-1.5 px-4 py-3 rounded-xl border font-bold text-sm transition-all shadow-sm ${!selectedSubcategory
                ? 'bg-blue-600 text-white border-blue-600 shadow-blue-200'
                : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:text-blue-600'
                }`}
            >
              <span className="text-base">🛠️</span>
              <span className="whitespace-nowrap">Our Services</span>
            </button>

            {/* Category Dropdown */}
            <div className="relative flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                className={`w-full flex items-center justify-between px-3 py-3 rounded-xl border font-bold text-sm transition-all shadow-sm ${selectedSubcategory
                  ? 'bg-blue-600 text-white border-blue-600 shadow-blue-200'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300'
                  }`}
              >
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-base shrink-0">
                    {!selectedSubcategory ? '🛎️' : (selectedSubcategory.emoji || '🛠️')}
                  </span>
                  <span className="truncate">
                    {!selectedSubcategory ? 'Category' : selectedSubcategory.name}
                  </span>
                </div>
                <ChevronDown className={`w-4 h-4 shrink-0 ml-1 transition-transform duration-200 ${isCategoryDropdownOpen ? 'rotate-180' : ''
                  } ${selectedSubcategory ? 'text-white/80' : 'text-gray-400'}`} />
              </button>

              {isCategoryDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsCategoryDropdownOpen(false)}
                  />
                  <div className="absolute top-full right-0 left-0 mt-1.5 z-50 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 max-h-72 overflow-y-auto divide-y divide-gray-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <button
                      type="button"
                      onClick={() => {
                        handleSubcategorySelect(null);
                        setIsCategoryDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold transition-colors ${!selectedSubcategory
                        ? 'bg-blue-50 text-blue-600'
                        : 'text-gray-700 hover:bg-gray-50'
                        }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>🛠️</span>
                        <span>Our Services</span>
                      </span>
                      {!selectedSubcategory && <Check className="w-4 h-4 text-blue-600" />}
                    </button>
                    {studentSubcategories.map(subcategory => (
                      <button
                        key={subcategory.id}
                        type="button"
                        onClick={() => {
                          handleSubcategorySelect(subcategory);
                          setIsCategoryDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold transition-colors ${selectedSubcategory?.id === subcategory.id
                          ? 'bg-blue-50 text-blue-600'
                          : 'text-gray-700 hover:bg-gray-50'
                          }`}
                      >
                        <span className="flex items-center gap-2">
                          {subcategory.emoji && <span>{subcategory.emoji}</span>}
                          <span>{subcategory.name}</span>
                        </span>
                        {selectedSubcategory?.id === subcategory.id && <Check className="w-4 h-4 text-blue-600" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Desktop Navigation Bar (>= md) */}
          <div className="hidden md:block bg-white border rounded-lg shadow-sm mt-4 mb-6 relative group overflow-hidden">
            <div className="px-4 py-4">
              <div className="relative">
                <div className="flex space-x-3 overflow-x-auto pb-2 scroll-smooth">
                  <button
                    onClick={() => handleSubcategorySelect(null)}
                    className={`flex-shrink-0 px-4 py-2 rounded-lg border font-medium transition-colors whitespace-nowrap ${!selectedSubcategory
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-300 hover:border-blue-300 hover:text-blue-600'
                      }`}
                  >
                    Our Services
                  </button>
                  {studentSubcategories.map(subcategory => (
                    <button
                      key={subcategory.id}
                      onClick={() => handleSubcategorySelect(subcategory)}
                      className={`flex-shrink-0 px-4 py-2 rounded-lg border font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${selectedSubcategory?.id === subcategory.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-gray-700 border-gray-300 hover:border-blue-300 hover:text-blue-600'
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

          {/* Services Grid */}
          <div className="w-full px-0 md:px-4 py-8 flex-grow">
            {(loading && services.length === 0) ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="bg-gray-200 rounded-xl h-64 animate-pulse"></div>
                ))}
              </div>
            ) : services.length === 0 ? (
              <div className="text-center py-12">
                <Star className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No services found</h3>
              </div>
            ) : (
              <div className="mb-8">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">All Services</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                  {services.map(service => <ServiceCard key={service.id} service={service} />)}
                </div>
              </div>
            )}

            {loadingMore && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 mt-4">
                {[...Array(6)].map((_, i) => <div key={i} className="bg-gray-200 rounded-xl h-64 animate-pulse"></div>)}
              </div>
            )}

            <div ref={observerSentinel} className="h-4 w-full"></div>

            {currentPage >= totalPages && services.length > 0 && (
              <div className="text-center mt-8 py-4 text-gray-500">
                <p>🎉 You've seen all {totalCount} services!</p>
              </div>
            )}
          </div>

          <Footer />
        </div>
      </div>
    </div>
  );
};

export default Services;