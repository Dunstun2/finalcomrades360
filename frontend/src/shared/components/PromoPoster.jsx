import React, { useRef, useState, useEffect } from 'react';
import html2canvas from 'html2canvas';
import { Download, X, Copy, Check, Share2 } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { useAuth } from '@/contexts/AuthContext';
import { resolveImageUrl } from '@/utils/imageUtils';
import api from '@/shared/services/api';

const PromoPoster = ({ promo, onClose }) => {
  const posterRef = useRef(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [products, setProducts] = useState([]);
  const { user } = useAuth();

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Fetch products for the promo code
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        // If promo has specific product IDs, fetch those products
        if (promo.applicableProductIds && Array.isArray(promo.applicableProductIds) && promo.applicableProductIds.length > 0) {
          const productIds = promo.applicableProductIds.map(id => {
            const parts = String(id).split(':');
            return parts[0];
          }).filter(id => id);

          if (productIds.length > 0) {
            const response = await api.get(`/products?ids=${productIds.join(',')}`);
            setProducts((response.data.data || response.data.products || []).slice(0, 4));
            return;
          }
        }

        // Otherwise fetch random featured products
        const response = await api.get('/products?featured=true&limit=4');
        setProducts((response.data.data || response.data.products || []).slice(0, 4));
      } catch (error) {
        console.error('Failed to fetch products:', error);
        setProducts([]);
      }
    };

    fetchProducts();
  }, [promo]);

  const getPromoLink = () => {
    const envUrl = import.meta.env.VITE_API_URL;
    const origin = (envUrl && envUrl.startsWith('http'))
      ? envUrl.replace(/\/api\/?$/, '')
      : window.location.origin;

    const ref = user?.referralCode || 'PROMO';
    return `${origin}/?ref=${ref}&promo=${promo.code}`;
  };

  const handleDownload = async () => {
    if (!posterRef.current) return;
    setIsGenerating(true);
    try {
      const canvas = await html2canvas(posterRef.current, {
        useCORS: true,
        allowTaint: true,
        scale: 3,
        backgroundColor: '#ffffff'
      });
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      link.download = `comrades360-promo-${promo.code}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error('Failed to generate poster:', error);
      alert('Failed to generate poster image. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(getPromoLink());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error('Copy failed:', e);
    }
  };

  const handleShare = async () => {
    if (!posterRef.current) return;
    setIsGenerating(true);
    try {
      const canvas = await html2canvas(posterRef.current, {
        useCORS: true,
        allowTaint: true,
        scale: 3,
        backgroundColor: '#ffffff'
      });

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png', 1.0));
      const file = new File([blob], `comrades360-promo-${promo.code}.png`, { type: 'image/png' });
      const shareUrl = getPromoLink();
      const shareText = `Get ${promo.discountPercentage}% OFF with promo code ${promo.code} on Comrades360!`;

      const shareData = {
        files: [file],
        title: 'Comrades360 Promo Code',
        text: `${shareText}\n\nShop here: ${shareUrl}`
      };

      if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
        await navigator.share(shareData);
      } else if (navigator.share) {
        await navigator.share({
          files: [file],
          title: 'Comrades360 Promo Code',
          text: shareText
        });
        await navigator.clipboard.writeText(shareUrl);
      } else {
        // Fallback: Download and copy link
        const dataUrl = canvas.toDataURL('image/png', 1.0);
        const link = document.createElement('a');
        link.download = `comrades360-promo-${promo.code}.png`;
        link.href = dataUrl;
        link.click();
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch (err) {
      console.error('Sharing failed:', err);
      if (err.name !== 'AbortError') {
        alert('Failed to share.');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 z-[999] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl overflow-hidden shadow-2xl max-w-6xl w-full my-auto">

        {/* Header */}
        <div className="bg-gradient-to-r from-purple-600 to-pink-600 px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-black text-white">Promo Code Poster</h3>
            <p className="text-xs text-purple-100 mt-0.5">Landscape format for social media</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/20 rounded-full transition text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Landscape Poster Preview */}
          <div className="bg-gray-100 rounded-3xl p-8 flex justify-center overflow-x-auto">
            <div
              ref={posterRef}
              className="bg-white w-[1200px] h-[630px] rounded-2xl shadow-2xl overflow-hidden flex flex-shrink-0"
              style={{ aspectRatio: '1200/630' }}
            >
              {/* Left Side - Gradient with Discount */}
              <div className="w-[45%] bg-gradient-to-br from-purple-600 via-pink-500 to-red-500 p-12 flex flex-col justify-between relative overflow-hidden">
                {/* Decorative circles */}
                <div className="absolute -top-20 -left-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-white/10 rounded-full blur-3xl"></div>

                <div className="relative z-10">
                  {/* Logo/Brand */}
                  <div className="flex items-center gap-3 mb-8">
                    <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-xl">
                      <span className="text-4xl font-black text-purple-600">C</span>
                    </div>
                    <div>
                      <h1 className="text-3xl font-black text-white tracking-wider">COMRADES360</h1>
                      <p className="text-sm text-white/80 font-medium">.SHOP</p>
                    </div>
                  </div>

                  {/* Limited Time Badge */}
                  <div className="inline-block px-6 py-2 bg-white/20 backdrop-blur-md rounded-full mb-6">
                    <p className="text-sm font-black text-white uppercase tracking-widest">🎉 Limited Time Offer</p>
                  </div>

                  {/* Discount Amount */}
                  <div className="mb-6">
                    <h2 className="text-8xl font-black text-white leading-none mb-3">
                      {promo.discountPercentage}%
                    </h2>
                    <p className="text-4xl font-black text-white/90">OFF</p>
                    <p className="text-2xl font-bold text-white/80 mt-2 uppercase">
                      {promo.orderType && promo.orderType !== 'all' ? promo.orderType : 'EVERYTHING'}
                    </p>
                  </div>
                </div>

                {/* Promo Code Section */}
                <div className="relative z-10">
                  <div className="bg-white/20 backdrop-blur-md rounded-2xl p-6 border-2 border-white/30">
                    <p className="text-xs font-black text-white/80 uppercase tracking-widest mb-3 text-center">
                      Use Promo Code
                    </p>
                    <div className="bg-white rounded-xl px-8 py-4 text-center">
                      <p className="text-4xl font-black text-purple-600 tracking-wider">{promo.code}</p>
                    </div>
                    {promo.minOrderValue > 0 && (
                      <p className="text-xs font-bold text-white/90 text-center mt-3">
                        Min Order: KES {promo.minOrderValue}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Side - Products & Info */}
              <div className="w-[55%] bg-white p-10 flex flex-col">
                {/* Product Grid */}
                <div className="flex-1 mb-6">
                  <h3 className="text-2xl font-black text-gray-800 mb-6 uppercase tracking-tight">
                    Shop Now & Save Big!
                  </h3>

                  {products.length > 0 ? (
                    <div className="grid grid-cols-2 gap-4">
                      {products.map((product, idx) => (
                        <div key={idx} className="bg-gray-50 rounded-xl overflow-hidden border-2 border-gray-100 hover:border-purple-200 transition">
                          <div className="aspect-square bg-white relative">
                            <img
                              src={resolveImageUrl(product.coverImage || product.images?.[0])}
                              alt={product.name}
                              className="w-full h-full object-cover"
                              crossOrigin="anonymous"
                            />
                            {/* Discount Badge */}
                            <div className="absolute top-2 right-2 bg-red-500 text-white px-3 py-1 rounded-full">
                              <p className="text-xs font-black">-{promo.discountPercentage}%</p>
                            </div>
                          </div>
                          <div className="p-3">
                            <p className="text-sm font-bold text-gray-800 truncate">{product.name}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs text-gray-400 line-through">
                                KES {product.displayPrice || product.basePrice}
                              </span>
                              <span className="text-sm font-black text-green-600">
                                KES {Math.round((product.displayPrice || product.basePrice) * (1 - promo.discountPercentage / 100))}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center bg-gray-50 rounded-xl">
                      <p className="text-gray-400">Loading products...</p>
                    </div>
                  )}
                </div>

                {/* Bottom Section - QR, Dates, Contact */}
                <div className="border-t-2 border-gray-100 pt-6">
                  <div className="flex items-center justify-between gap-6">
                    {/* QR Code */}
                    <div className="flex items-center gap-4">
                      <div className="bg-white p-3 rounded-xl border-2 border-purple-200 shadow-lg">
                        <QRCodeCanvas value={getPromoLink()} size={80} level="H" includeMargin={false} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-purple-600 uppercase tracking-wider mb-1">Scan to Shop</p>
                        <p className="text-xs text-gray-500">or use code:</p>
                        <p className="text-sm font-black text-gray-800">{user?.referralCode || 'PROMO'}</p>
                      </div>
                    </div>

                    {/* Validity Dates */}
                    {(promo.validFrom || promo.validUntil) && (
                      <div className="flex-1 bg-yellow-50 rounded-xl px-4 py-3 border border-yellow-200">
                        <div className="flex items-center justify-between text-xs">
                          {promo.validFrom && (
                            <div>
                              <p className="font-black text-yellow-600 uppercase mb-1">From</p>
                              <p className="font-bold text-yellow-900">{new Date(promo.validFrom).toLocaleDateString()}</p>
                            </div>
                          )}
                          {promo.validFrom && promo.validUntil && (
                            <div className="w-px h-10 bg-yellow-300"></div>
                          )}
                          {promo.validUntil && (
                            <div>
                              <p className="font-black text-yellow-600 uppercase mb-1">Until</p>
                              <p className="font-bold text-yellow-900">{new Date(promo.validUntil).toLocaleDateString()}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Contact */}
                    <div className="text-right">
                      <p className="text-lg font-black text-purple-600 tracking-tight">
                        {(typeof window !== 'undefined' && window.location.hostname && !window.location.hostname.includes('localhost')) ? window.location.hostname.replace(/^www\./, '').toUpperCase() : 'COMRADES360.CO.KE'}
                      </p>
                      <p className="text-xs text-gray-500 font-medium mt-1">📞 {user?.phone || '0757 588 395'}</p>
                      <p className="text-xs text-gray-500 font-medium">🌐 Free Delivery Available</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-4">
            <button
              onClick={handleShare}
              disabled={isGenerating}
              className="w-full flex items-center justify-center gap-3 py-4 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-2xl font-black text-lg shadow-xl shadow-purple-200 hover:shadow-2xl transition-all disabled:opacity-50"
            >
              <Share2 size={20} />
              {isGenerating ? 'Generating...' : 'Share Poster + Link'}
            </button>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleDownload}
                disabled={isGenerating}
                className="flex items-center justify-center gap-2 py-3 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition disabled:opacity-50"
              >
                <Download size={18} />
                Download
              </button>
              <button
                onClick={handleCopyLink}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl font-bold transition-all border ${copied
                    ? 'bg-green-600 text-white border-green-600'
                    : 'bg-gray-100 text-gray-700 border-gray-100 hover:bg-gray-200'
                  }`}
              >
                {copied ? (
                  <>
                    <Check size={18} />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy size={18} />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PromoPoster;
