import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useConversation } from '@elevenlabs/react';
import html2canvas from 'html2canvas';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import Menu from './components/Menu';
import Cart from './components/Cart';
import DevTools from './components/DevTools';
import { getFirebase } from './lib/firebase';

function App() {
  const [isConnecting, setIsConnecting] = useState(false);
  const [devToolsOpen, setDevToolsOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [routeOrderId, setRouteOrderId] = useState(null);
  const [routeOrderKey, setRouteOrderKey] = useState(null);
  const [routePaymentStatus, setRoutePaymentStatus] = useState(null);
  const [routeOrderLoading, setRouteOrderLoading] = useState(false);
  const [routeOrderError, setRouteOrderError] = useState(null);
  const agentId = import.meta.env.VITE_ELEVENLABS_AGENT_ID || '';
  const apiKey = import.meta.env.VITE_ELEVENLABS_API_KEY || '';
  const signedUrlFunctionUrl =
    import.meta.env.VITE_ELEVENLABS_SIGNED_URL_FUNCTION_URL ||
    (import.meta.env.PROD ? '/api/elevenlabs/signed-url' : '');
  const enableDevTools = import.meta.env.VITE_ENABLE_DEVTOOLS === 'true';
  const debugAnimations = import.meta.env.VITE_DEBUG_ANIMATIONS === 'true';
  const stripeCheckoutFunctionUrl = import.meta.env.VITE_STRIPE_CHECKOUT_FUNCTION_URL || '';
  const geminiScreenQaFunctionUrl = import.meta.env.VITE_GEMINI_SCREEN_QA_FUNCTION_URL || '';
  const firebaseProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || '';

  const firebase = useMemo(() => getFirebase(), []);

  const [menu, setMenu] = useState(() => []);
  const [menuLoading, setMenuLoading] = useState(() => Boolean(firebase.enabled && firebase.db));

  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);

  // Refs keep the latest state inside tool handlers
  const cartRef = useRef(cart);
  const ordersRef = useRef(orders);
  const menuRef = useRef(menu);
  const cartDockRef = useRef(null);
  const voiceButtonRef = useRef(null);

  const scheduleUi = useCallback((fn) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => fn());
      return;
    }
    fn();
  }, []);

  const getCategoryEmoji = useCallback((category) => {
    const emojiMap = {
      Burgers: '🍔',
      Sides: '🍟',
      Salads: '🥗',
      Kids: '🧒',
      Desserts: '🍦',
      Drinks: '🥤',
    };
    return emojiMap[category] || '🍽️';
  }, []);

  const animateTokenToCart = useCallback((startRect, emoji) => {
    if (!startRect || !cartDockRef.current) return;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) return;

    const cartRect = cartDockRef.current.getBoundingClientRect();
    const startX = startRect.left + startRect.width / 2;
    const startY = startRect.top + startRect.height / 2;
    const targetX = cartRect.left + Math.min(40, cartRect.width * 0.2);
    const targetY = cartRect.top + Math.min(60, cartRect.height * 0.25);
    const deltaX = targetX - startX;
    const deltaY = targetY - startY;

    const token = document.createElement('div');
    token.textContent = emoji;
    token.style.position = 'fixed';
    token.style.left = `${startX - 28}px`;
    token.style.top = `${startY - 28}px`;
    token.style.width = '56px';
    token.style.height = '56px';
    token.style.borderRadius = '9999px';
    token.style.display = 'flex';
    token.style.alignItems = 'center';
    token.style.justifyContent = 'center';
    token.style.fontSize = '28px';
    token.style.background = 'rgba(249, 115, 22, 0.18)';
    token.style.backdropFilter = 'blur(6px)';
    token.style.border = '1px solid rgba(249, 115, 22, 0.35)';
    token.style.boxShadow = '0 12px 40px rgba(15, 23, 42, 0.18)';
    token.style.pointerEvents = 'none';
    token.style.zIndex = '99999';

    document.body.appendChild(token);

    const animation = token.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
        { transform: `translate3d(${deltaX * 0.55}px, ${deltaY * 0.55 - 18}px, 0) scale(0.75)`, opacity: 0.9, offset: 0.55 },
        { transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(0.22)`, opacity: 0.2 },
      ],
      {
        duration: 900,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      }
    );

    animation.onfinish = () => token.remove();
    animation.oncancel = () => token.remove();
  }, []);

  const animateFlyToCart = useCallback((sourceElement) => {
    if (!sourceElement || !cartDockRef.current) return;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) return;

    const cartRect = cartDockRef.current.getBoundingClientRect();
    const sourceRect = sourceElement.getBoundingClientRect();

    // Create a lightweight visual clone to animate.
    const flyNode = sourceElement.cloneNode(true);
    flyNode.style.position = 'fixed';
    flyNode.style.left = `${sourceRect.left}px`;
    flyNode.style.top = `${sourceRect.top}px`;
    flyNode.style.width = `${sourceRect.width}px`;
    flyNode.style.height = `${sourceRect.height}px`;
    flyNode.style.margin = '0';
    flyNode.style.pointerEvents = 'none';
    flyNode.style.zIndex = '9999';
    flyNode.style.transformOrigin = 'center';
    flyNode.style.borderRadius = '12px';
    flyNode.style.overflow = 'hidden';
    flyNode.style.boxShadow = '0 12px 40px rgba(15, 23, 42, 0.18)';
    flyNode.style.background = 'white';

    document.body.appendChild(flyNode);

    // Target: top-left area of cart
    const targetX = cartRect.left + Math.min(40, cartRect.width * 0.2);
    const targetY = cartRect.top + Math.min(60, cartRect.height * 0.25);
    const deltaX = targetX - sourceRect.left;
    const deltaY = targetY - sourceRect.top;

    const animation = flyNode.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
        { transform: `translate3d(${deltaX * 0.55}px, ${deltaY * 0.55 - 18}px, 0) scale(0.7)`, opacity: 0.9, offset: 0.55 },
        { transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(0.22)`, opacity: 0.25 },
      ],
      {
        duration: 900,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      }
    );

    animation.onfinish = () => {
      flyNode.remove();
    };
    animation.oncancel = () => {
      flyNode.remove();
    };
  }, []);

  const animateFlyToCartByItemId = useCallback((itemId) => {
    if (typeof document === 'undefined') return;
    const item = menuRef.current.find((m) => m.id === parseInt(itemId, 10));
    const emoji = getCategoryEmoji(item?.category);

    const card = document.querySelector(`[data-menu-card][data-item-id="${itemId}"]`);
    const flySource = card?.querySelector?.('[data-fly-image]') || card;
    if (flySource) {
      animateFlyToCart(flySource);
      return;
    }

    const fallbackSource = voiceButtonRef.current;
    if (fallbackSource) {
      animateTokenToCart(fallbackSource.getBoundingClientRect(), emoji);
      return;
    }

    animateTokenToCart(
      {
        left: window.innerWidth * 0.2,
        top: window.innerHeight * 0.8,
        width: 56,
        height: 56,
      },
      emoji
    );
  }, [animateFlyToCart, animateTokenToCart, getCategoryEmoji]);

  const animateHandClickToRect = useCallback((targetRect) => {
    if (!targetRect) return false;
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) return false;

    const startRect = voiceButtonRef.current?.getBoundingClientRect?.();
    const startX = (startRect?.left ?? window.innerWidth * 0.12) + (startRect?.width ?? 56) / 2;
    const startY = (startRect?.top ?? window.innerHeight * 0.86) + (startRect?.height ?? 56) / 2;

    const endX = targetRect.left + targetRect.width * 0.72;
    const endY = targetRect.top + targetRect.height * 0.62;

    const hand = document.createElement('div');
    hand.textContent = '👆';
    hand.style.position = 'fixed';
    hand.style.left = `${startX - 18}px`;
    hand.style.top = `${startY - 18}px`;
    hand.style.width = '36px';
    hand.style.height = '36px';
    hand.style.fontSize = '34px';
    hand.style.lineHeight = '36px';
    hand.style.pointerEvents = 'none';
    hand.style.zIndex = '99999';

    document.body.appendChild(hand);

    const deltaX = endX - startX;
    const deltaY = endY - startY;

    const animation = hand.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 0 },
        { transform: `translate3d(${deltaX * 0.75}px, ${deltaY * 0.75}px, 0) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(1)`, opacity: 1, offset: 0.82 },
        { transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(0.82)`, opacity: 1, offset: 0.9 },
        { transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(1)`, opacity: 1 },
      ],
      {
        duration: 650,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      }
    );

    animation.onfinish = () => hand.remove();
    animation.oncancel = () => hand.remove();

    return true;
  }, []);

  const animateHandClickByItemId = useCallback((itemId) => {
    if (typeof document === 'undefined') return false;
    const card = document.querySelector(`[data-menu-card][data-item-id="${itemId}"]`);
    if (!card) return false;

    const addButton = card.querySelector('[data-add-button]') || card;
    const rect = addButton.getBoundingClientRect();
    return animateHandClickToRect(rect);
  }, [animateHandClickToRect]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    menuRef.current = menu;
  }, [menu]);

  useEffect(() => {
    if (!firebase.enabled || !firebase.db) return;

    let cancelled = false;
    (async () => {
      setMenuLoading(true);
      try {
        const snapshot = await getDocs(collection(firebase.db, 'menuItems'));
        const items = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              ...data,
              id: data?.id ?? d.id,
            };
          })
          .filter((item) => item && item.name && item.price != null);

        if (cancelled) return;

        if (items.length > 0) {
          const sorted = items
            .slice()
            .sort((a, b) => (parseInt(a.id, 10) || 0) - (parseInt(b.id, 10) || 0));

          setMenu(sorted);
          return;
        }

        setMenu([]);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Failed to load menu from Firestore.', error);

        if (!cancelled) {
          setMenu([]);
        }
      } finally {
        if (!cancelled) {
          setMenuLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [firebase]);

  // NOTE: This kiosk UI is shared by many sequential users.
  // Avoid subscribing to the full orders collection so prior customers' orders
  // are not retained or shown on-screen.

  const { startSession, endSession, status } = useConversation();
  const isConnected = status === 'connected';

  const endSessionRef = useRef(endSession);
  useEffect(() => {
    endSessionRef.current = endSession;
  }, [endSession]);

  useEffect(() => {
    return () => {
      endSessionRef.current?.().catch(() => undefined);
    };
  }, []);

  const readRouteFromUrl = useCallback(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const orderIdParam = url.searchParams.get('orderId');
    const paymentParam = url.searchParams.get('payment');

    const normalizedOrderId = orderIdParam != null && orderIdParam !== '' ? Number(orderIdParam) : null;
    setRouteOrderId(!Number.isNaN(normalizedOrderId) ? normalizedOrderId : null);
    setRouteOrderKey(orderIdParam != null && orderIdParam !== '' ? String(orderIdParam) : null);
    setRoutePaymentStatus(paymentParam || null);
    setRouteOrderError(null);
    setRouteOrderLoading(orderIdParam != null && orderIdParam !== '');
  }, []);

  useEffect(() => {
    readRouteFromUrl();
    if (typeof window === 'undefined') return;
    const onPopState = () => readRouteFromUrl();
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [readRouteFromUrl]);

  const categories = useMemo(() => ['All', ...new Set(menu.map((item) => item.category))], [menu]);
  const filteredMenu = useMemo(
    () => (selectedCategory === 'All' ? menu : menu.filter((item) => item.category === selectedCategory)),
    [menu, selectedCategory]
  );

  const setCategoryFilter = useCallback((params) => {
    const rawCategory = params?.category;
    if (!rawCategory) {
      return {
        success: false,
        message: 'Missing category. Use one of the available categories or "All".',
        categories: ['All', ...new Set(menuRef.current.map((item) => item.category))],
        selectedCategory,
      };
    }

    const normalized = String(rawCategory).trim();
    const categories = ['All', ...new Set(menuRef.current.map((item) => item.category))];
    const match = categories.find((c) => c.toLowerCase() === normalized.toLowerCase());
    if (!match) {
      return {
        success: false,
        message: `Unknown category: ${normalized}`,
        categories,
        selectedCategory,
      };
    }

    setSelectedCategory(match);

    return {
      success: true,
      message: `Category filter set to: ${match}`,
      selectedCategory: match,
      categories,
    };
  }, [selectedCategory]);

  // Client tool functions (used by ElevenLabs + DevTools)
  const getMenu = useCallback((params) => {
    const { category } = params || {};
    const chosenCategory = category || selectedCategory;
    const items = chosenCategory && chosenCategory !== 'All'
      ? menuRef.current.filter((item) => item.category.toLowerCase() === chosenCategory.toLowerCase())
      : menuRef.current;

    return {
      success: true,
      menu: items,
      message: `Found ${items.length} items${chosenCategory ? ` in ${chosenCategory}` : ''}`,
    };
  }, [selectedCategory]);

  const addToCart = useCallback((params) => {
    const { itemId, quantity = 1 } = params;
    const normalizeId = (value) => String(value ?? '').trim();
    const normalizedItemId = normalizeId(itemId);
    const qty = Math.max(1, Number(quantity) || 1);

    const item = menuRef.current.find((m) => normalizeId(m.id) === normalizedItemId);
    if (!item) {
      return { success: false, message: 'Item not found' };
    }

    setCart((prev) => {
      const exists = prev.find((c) => c.id === item.id);
      if (exists) {
        return prev.map((c) => (c.id === item.id ? { ...c, quantity: c.quantity + qty } : c));
      }
      return [...prev, { ...item, quantity: qty }];
    });

    return { success: true, message: `Added ${qty}× ${item.name} to cart`, item, quantity: qty };
  }, []);

  const addToCartWithAnimation = useCallback((params) => {
    const rawItemId = params?.itemId ?? params?.item_id ?? params?.id;
    const parsedItemId = rawItemId != null ? parseInt(rawItemId, 10) : null;

    if (debugAnimations) {
      // eslint-disable-next-line no-console
      console.log('[anim] add_to_cart called', {
        rawItemId,
        parsedItemId,
        hasCartDock: !!cartDockRef.current,
        hasVoiceBtn: !!voiceButtonRef.current,
      });
    }

    if (parsedItemId != null && !Number.isNaN(parsedItemId)) {
      scheduleUi(() => {
        try {
          const handRan = animateHandClickByItemId(parsedItemId);
          if (debugAnimations) {
            // eslint-disable-next-line no-console
            console.log('[anim] handClick', { itemId: parsedItemId, handRan });
          }

          window.setTimeout(() => {
            try {
              animateFlyToCartByItemId(parsedItemId);
            } catch (error) {
              if (debugAnimations) {
                // eslint-disable-next-line no-console
                console.warn('[anim] animateFlyToCartByItemId failed', error);
              }
            }
          }, handRan ? 420 : 0);
        } catch (error) {
          if (debugAnimations) {
            // eslint-disable-next-line no-console
            console.warn('[anim] handClick scheduling failed', error);
          }
          try {
            animateFlyToCartByItemId(parsedItemId);
          } catch {
            // ignore
          }
        }
      });
    }

    return addToCart({
      itemId: rawItemId ?? params?.itemId,
      quantity: params?.quantity,
    });
  }, [addToCart, animateFlyToCartByItemId, animateHandClickByItemId, debugAnimations, scheduleUi]);

  const addToCartFromUi = useCallback((item, event) => {
    try {
      const card = event?.currentTarget?.closest?.('[data-menu-card]');
      const flySource = card?.querySelector?.('[data-fly-image]') || card;
      animateFlyToCart(flySource);
    } catch {
      // Ignore animation failures; still add item.
    }

    return addToCart({ itemId: item.id, quantity: 1 });
  }, [addToCart, animateFlyToCart]);

  const removeFromCart = useCallback((params) => {
    const { itemId } = params;
    const normalizeId = (value) => String(value ?? '').trim();
    const normalizedItemId = normalizeId(itemId);
    setCart((prev) => prev.filter((item) => normalizeId(item.id) !== normalizedItemId));
    return { success: true, message: 'Item removed from cart' };
  }, []);

  const getCart = useCallback(() => {
    const currentCart = cartRef.current;
    const total = currentCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return {
      success: true,
      cart: currentCart,
      itemCount: currentCart.reduce((sum, item) => sum + item.quantity, 0),
      total: total.toFixed(2),
    };
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    return { success: true, message: 'Cart cleared' };
  }, []);

  const placeOrder = useCallback(async (params = {}) => {
    const currentCart = cartRef.current;
    if (currentCart.length === 0) {
      return { success: false, message: 'Cart is empty' };
    }

    const total = currentCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const orderId = Date.now();
    const paymentPayload = {
      orderId,
      amount: total.toFixed(2),
      currency: 'USD',
      items: currentCart.map((item) => ({ id: item.id, name: item.name, qty: item.quantity, price: item.price })),
    };

    let checkoutUrl = '';
    if (stripeCheckoutFunctionUrl) {
      try {
        const trimmed = String(stripeCheckoutFunctionUrl).trim().replace(/\/+$/, '');
        const isEmulatorBase = /:\/\/127\.0\.0\.1:5001$|:\/\/localhost:5001$/.test(trimmed);
        const hasFunctionPath = trimmed.includes('createCheckoutSession');
        const resolvedCheckoutUrl = isEmulatorBase && !hasFunctionPath && firebaseProjectId
          ? `${trimmed}/${firebaseProjectId}/us-central1/createCheckoutSession`
          : trimmed;

        const res = await fetch(resolvedCheckoutUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(paymentPayload),
        });

        const json = await res.json().catch(() => ({}));
        const url = json?.url || json?.checkoutUrl;
        if (typeof url === 'string' && url.startsWith('http')) {
          checkoutUrl = url;
        }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Stripe checkout link creation failed; falling back to demo QR.', error);
      }
    }

    const orderUrl = (() => {
      if (typeof window === 'undefined') return '';
      const url = new URL(window.location.href);
      url.searchParams.set('orderId', String(orderId));
      url.searchParams.delete('payment');
      return url.toString();
    })();

    const qrText = orderUrl || JSON.stringify(paymentPayload);
    const qrData = encodeURIComponent(qrText);
    const qrUrl = `https://quickchart.io/qr?text=${qrData}&size=220`;

    const order = {
      id: orderId,
      items: [...currentCart],
      total: total.toFixed(2),
      status: 'Awaiting Payment',
      paymentStatus: 'pending',
      qrUrl,
      orderUrl,
      checkoutUrl,
      timestamp: new Date().toISOString(),
    };

    if (firebase.enabled && firebase.db) {
      try {
        await setDoc(doc(firebase.db, 'orders', String(orderId)), order, { merge: true });
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Failed to write order to Firestore; using local state.', error);
        setOrders((prev) => [...prev, order]);
      }
    } else {
      setOrders((prev) => [...prev, order]);
    }

    setCurrentOrder(order);
    setCart([]);

    return {
      success: true,
      message: 'Order created. Scan the QR code to view your order and pay.',
      orderId: order.id,
      qrUrl,
      orderUrl,
      checkoutUrl,
      total: order.total,
      paymentStatus: order.paymentStatus,
    };
  }, [firebase, firebaseProjectId, stripeCheckoutFunctionUrl]);

  const askAboutScreen = useCallback(
    async ({ question } = {}) => {
      const q = String(question || '').trim();
      if (!q) {
        return { ok: false, error: 'Missing question' };
      }

      if (typeof document === 'undefined') {
        return { ok: false, error: 'Not supported in this environment' };
      }

      const el = document.querySelector('#root') || document.body;
      if (!el) {
        return { ok: false, error: 'Unable to capture screen (missing root element)' };
      }

      let dataUrl = '';
      try {
        const canvas = await html2canvas(el, {
          useCORS: true,
          allowTaint: true,
          logging: false,
          scale: 1,
        });
        // JPEG keeps payload smaller; quality tuned to preserve UI readability.
        dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      } catch (error) {
        return { ok: false, error: `Screenshot capture failed: ${error?.message || 'unknown error'}` };
      }

      const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
      if (!match) {
        return { ok: false, error: 'Screenshot encoding failed' };
      }

      const mimeType = String(match[1] || '').trim();
      const imageBase64 = String(match[2] || '').trim();

      const resolvedUrl = (() => {
        const trimmed = String(geminiScreenQaFunctionUrl).trim().replace(/\/+$/, '');
        if (trimmed) {
          const isEmulatorBase = /:\/\/127\.0\.0\.1:5001$|:\/\/localhost:5001$/.test(trimmed);
          const hasFunctionPath = trimmed.includes('askScreenQuestion');
          return isEmulatorBase && !hasFunctionPath && firebaseProjectId
            ? `${trimmed}/${firebaseProjectId}/us-central1/askScreenQuestion`
            : trimmed;
        }

        if (firebaseProjectId) {
          return `https://us-central1-${firebaseProjectId}.cloudfunctions.net/askScreenQuestion`;
        }

        return '';
      })();

      if (!resolvedUrl) {
        return {
          ok: false,
          error: 'Missing function URL (set VITE_GEMINI_SCREEN_QA_FUNCTION_URL or VITE_FIREBASE_PROJECT_ID).',
        };
      }

      try {
        const res = await fetch(resolvedUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, mimeType, imageBase64 }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || `Request failed (${res.status})` };
        }

        return json;
      } catch (error) {
        return { ok: false, error: error?.message || 'Network error' };
      }
    },
    [firebaseProjectId, geminiScreenQaFunctionUrl]
  );

  const handlePlaceOrderFromUi = useCallback(async () => {
    if (isPlacingOrder) return;
    setIsPlacingOrder(true);
    try {
      await placeOrder({});
    } finally {
      setIsPlacingOrder(false);
    }
  }, [isPlacingOrder, placeOrder]);

  const activeRouteOrder = useMemo(() => {
    if (!routeOrderKey) return null;
    return orders.find((o) => String(o?.id) === String(routeOrderKey)) || null;
  }, [orders, routeOrderKey]);

  useEffect(() => {
    if (!routeOrderKey) return;

    if (activeRouteOrder) {
      setRouteOrderLoading(false);
      setRouteOrderError(null);
      return;
    }

    if (!firebase.enabled || !firebase.db) {
      setRouteOrderLoading(false);
      setRouteOrderError('Order not available (Firebase not configured).');
      return;
    }

    let cancelled = false;
    setRouteOrderLoading(true);
    setRouteOrderError(null);

    (async () => {
      try {
        const snap = await getDoc(doc(firebase.db, 'orders', String(routeOrderKey)));
        if (cancelled) return;

        if (!snap.exists()) {
          setRouteOrderLoading(false);
          setRouteOrderError('Order not found.');
          return;
        }

        const data = snap.data() || {};
        const fetchedOrder = {
          ...data,
          id: data?.id ?? routeOrderKey,
        };

        setOrders((prev) => {
          const existing = prev.find((o) => String(o?.id) === String(fetchedOrder.id));
          if (existing) {
            return prev.map((o) => (String(o?.id) === String(fetchedOrder.id) ? { ...o, ...fetchedOrder } : o));
          }
          return [...prev, fetchedOrder];
        });

        setRouteOrderLoading(false);
        setRouteOrderError(null);
      } catch (error) {
        if (cancelled) return;
        const code = error?.code ? ` (${error.code})` : '';
        setRouteOrderLoading(false);
        setRouteOrderError(`Failed to load order${code}.`);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeRouteOrder, firebase, routeOrderKey]);

  useEffect(() => {
    if (!routeOrderKey || !routePaymentStatus) return;
    if (routePaymentStatus !== 'success') return;

    const order = ordersRef.current.find((o) => String(o?.id) === String(routeOrderKey));
    if (order?.paymentStatus === 'paid') return;

    const updates = {
      paymentStatus: 'paid',
      status: 'Preparing',
      paidAt: new Date().toISOString(),
    };

    // Update local state so the UI reflects payment immediately.
    setOrders((prev) => prev.map((o) => (String(o?.id) === String(routeOrderKey) ? { ...o, ...updates } : o)));

    if (firebase.enabled && firebase.db) {
      setDoc(doc(firebase.db, 'orders', String(routeOrderKey)), updates, { merge: true }).catch(() => undefined);
    }

    // Shared kiosk: after a successful payment, reset to a clean session.
    setCart([]);
    setCurrentOrder(null);
    setOrders([]);
    setSelectedCategory('All');

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('orderId');
      url.searchParams.delete('payment');
      window.history.pushState({}, '', url.toString());
    }
    readRouteFromUrl();
  }, [firebase, readRouteFromUrl, routeOrderKey, routePaymentStatus]);

  const startConversation = async () => {
    if (!agentId) {
      alert('Missing ElevenLabs agent id. Please set VITE_ELEVENLABS_AGENT_ID.');
      return;
    }

    setIsConnecting(true);
    try {
      // Docs recommend requesting mic permission before starting a voice session.
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (micError) {
        const name = micError?.name ? ` (${micError.name})` : '';
        const message = micError?.message ? `: ${micError.message}` : '';
        alert(`Microphone permission required${name}${message}`);
        return;
      }

      const clientTools = {
        // Per docs, tool return values are passed back to the agent.
        // Return strings so the agent can reliably read the response.
        get_menu: async (params) => JSON.stringify(getMenu(params)),
        set_category_filter: async (params) => JSON.stringify(setCategoryFilter(params)),
        add_to_cart: async (params) => JSON.stringify(addToCartWithAnimation(params)),
        remove_from_cart: async (params) => JSON.stringify(removeFromCart(params)),
        get_cart: async () => JSON.stringify(getCart()),
        clear_cart: async () => JSON.stringify(clearCart()),
        place_order: async (params) => JSON.stringify(await placeOrder(params)),
        ask_about_screen: async (params) => JSON.stringify(await askAboutScreen(params)),
      };

      // For agents that require auth, the docs recommend generating a signed URL on a server.
      // If `VITE_ELEVENLABS_SIGNED_URL_FUNCTION_URL` is set, we use it; otherwise we assume a public agent.
      let signedUrl = '';
      if (signedUrlFunctionUrl) {
        const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
        const url = new URL(signedUrlFunctionUrl, base);
        url.searchParams.set('agentId', agentId);
        const resp = await fetch(url.toString());
        if (!resp.ok) {
          throw new Error(`Failed to fetch ElevenLabs signed URL (${resp.status})`);
        }
        signedUrl = (await resp.text()).trim();
        if (!signedUrl) {
          throw new Error('Signed URL endpoint returned empty response');
        }
      }

      await startSession({
        ...(signedUrl ? { signedUrl } : { agentId }),
        connectionType: 'websocket',
        onConnect: (details) => console.log('ElevenLabs connected:', details),
        onDisconnect: (details) => console.log('ElevenLabs disconnected:', details),
        onError: (error) => console.error('ElevenLabs error:', error),
        onStatusChange: (next) => console.log('ElevenLabs status:', next),
        onDebug: (info) => console.log('ElevenLabs debug:', info),
        onModeChange: (mode) => console.log('Mode changed:', mode),
        onMessage: (message) => console.log('Message:', message),
        clientTools,
      });
    } catch (error) {
      const message = (() => {
        if (typeof error === 'string') return error;
        if (error && typeof error === 'object') {
          const maybeMessage = typeof error.message === 'string' ? error.message : '';
          const maybeName = typeof error.name === 'string' ? error.name : '';
          if (maybeName || maybeMessage) return `${maybeName}${maybeName && maybeMessage ? ': ' : ''}${maybeMessage}`;
          try {
            return JSON.stringify(error);
          } catch {
            return String(error);
          }
        }
        return String(error);
      })();

      console.error('Failed to start conversation:', error);
      const hint = signedUrlFunctionUrl
        ? ''
        : '\n\nIf your agent requires authentication, configure a signed URL endpoint (see @elevenlabs/react docs) and set VITE_ELEVENLABS_SIGNED_URL_FUNCTION_URL.';
      alert('Failed to connect: ' + message + hint);
    } finally {
      setIsConnecting(false);
    }
  };

  const endConversation = async () => {
    setIsConnecting(true);
    try {
      await endSession();
    } catch (error) {
      console.error('Failed to end conversation:', error);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleVoiceButton = () => {
    if (isConnected) {
      endConversation();
    } else {
      startConversation();
    }
  };

  const navigateHome = useCallback(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('orderId');
    url.searchParams.delete('payment');
    window.history.pushState({}, '', url.toString());
    readRouteFromUrl();
  }, [readRouteFromUrl]);

  if (routeOrderKey != null) {
    const order = activeRouteOrder;
    const isLoading = routeOrderLoading;

    return (
      <div className="min-h-screen bg-brand-50 text-slate-900">
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 space-y-6">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-500">Order details</p>
              <h1 className="text-2xl font-bold text-slate-900">Order {routeOrderId}</h1>
            </div>
            <button
              onClick={navigateHome}
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-card transition hover:text-brand-700"
            >
              Back to menu
            </button>
          </header>

          {isLoading && (
            <div className="rounded-2xl bg-white p-5 shadow-card">
              <p className="text-slate-700">Loading order…</p>
              <p className="mt-1 text-sm text-slate-500">If this never loads, make sure Firestore is enabled and the order exists.</p>
            </div>
          )}

          {!isLoading && routeOrderError && (
            <div className="rounded-2xl bg-white p-5 shadow-card">
              <p className="font-semibold text-slate-900">Couldn’t load order</p>
              <p className="mt-1 text-sm text-slate-600">{routeOrderError}</p>
              <p className="mt-1 text-xs text-slate-500">If you see a permission error, check Firestore rules allow reads for the orders collection.</p>
            </div>
          )}

          {!isLoading && !order && (
            <div className="rounded-2xl bg-white p-5 shadow-card">
              <p className="font-semibold text-slate-900">Order not found</p>
              <p className="mt-1 text-sm text-slate-600">This QR code link may be incorrect, or the order hasn’t synced yet.</p>
            </div>
          )}

          {order && (
            <>
              <div className="rounded-2xl bg-white p-5 shadow-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-slate-600">
                    <span className="font-semibold text-slate-900">Status:</span> {order.status}
                  </div>
                  <div className="text-sm text-slate-600">
                    <span className="font-semibold text-slate-900">Payment:</span> {order.paymentStatus}
                  </div>
                </div>

                <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                  <span><span className="font-semibold text-slate-900">Total:</span> ${order.total}</span>
                  <span><span className="font-semibold text-slate-900">Placed:</span> {new Date(order.timestamp).toLocaleString()}</span>
                  
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
                  <p className="text-sm font-semibold text-slate-900">Items</p>
                  <div className="mt-3 space-y-2">
                    {(order.items || []).map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-sm text-slate-700">
                        <span className="font-medium">{item.quantity}× {item.name}</span>
                        <span className="font-semibold">${(item.price * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {order.qrUrl && (
                <div className="rounded-2xl bg-white p-5 shadow-card space-y-3">
                  <p className="text-sm font-semibold text-slate-900">Order QR</p>
                  <div className="flex items-center justify-center">
                    <img src={order.qrUrl} alt="Order QR" className="h-48 w-48 rounded-xl border border-slate-200" />
                  </div>
                  {order.orderUrl && (
                    <a
                      href={order.orderUrl}
                      className="inline-flex w-full items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-card transition hover:text-brand-700"
                    >
                      Open/share order link
                    </a>
                  )}
                </div>
              )}

              <div className="rounded-2xl bg-white p-5 shadow-card space-y-3">
                <p className="text-sm font-semibold text-slate-900">Payment</p>
                {order.checkoutUrl ? (
                  <a
                    href={order.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-brand-700"
                  >
                    Pay now
                  </a>
                ) : (
                  <button
                    disabled
                    className="inline-flex w-full items-center justify-center rounded-xl bg-slate-200 px-5 py-3 text-sm font-semibold text-slate-500"
                  >
                    Payment link unavailable
                  </button>
                )}
                <p className="text-xs text-slate-500">This button opens Stripe Checkout (if configured for the order).</p>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-50 text-slate-900">
      <div className="w-full max-w-none px-3 md:px-6 pb-24 pt-6 space-y-6">
        <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-xl bg-brand-500 text-white flex items-center justify-center font-bold shadow-card p-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.06 23H19.72C20.56 23 21.25 22.35 21.35 21.53L23 5.05H18V1H16.03V5.05H11.06L11.36 7.39C13.07 7.86 14.67 8.71 15.63 9.65C17.07 11.07 18.06 12.54 18.06 14.94V23M1 22V21H16.03V22C16.03 22.54 15.58 23 15 23H2C1.45 23 1 22.54 1 22M16.03 15C16.03 7 1 7 1 15H16.03M1 17H16V19H1V17Z"/>
              </svg>
            </div>
            <div>
              <p className="text-sm text-slate-500">Voice-powered ordering</p>
              <h1 className="text-2xl font-bold text-slate-900">What would you like to eat today?</h1>
              <p className="text-slate-600">Fast kiosk flow with AI assistance. Tap or say your order.</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className={`rounded-full px-4 py-2 text-sm font-semibold shadow-card ${isConnected ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
              {isConnected ? '● Connected to ElevenLabs' : '○ Disconnected'}
            </div>
          </div>
        </header>

        <section className="grid gap-4 lg:grid-cols-[1fr,360px] xl:grid-cols-[1fr,380px]">
          <div className="space-y-4">
            {menuLoading ? (
              <div className="min-h-[50vh] p-6 flex flex-col items-center justify-center text-center">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-brand-500" />
                <p className="mt-4 text-sm font-semibold text-slate-900">Loading menu…</p>
                <p className="mt-1 text-xs text-slate-500">Please wait.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-full px-4 py-2 text-sm font-semibold transition shadow-card ${
                        selectedCategory === cat ? 'bg-brand-500 text-white' : 'bg-white text-slate-700 hover:text-brand-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <Menu menu={filteredMenu} addToCart={addToCartFromUi} />
              </>
            )}
          </div>

          <div ref={cartDockRef} className="space-y-4 w-full lg:w-[360px] xl:w-[380px] lg:ml-auto">
            <Cart
              cart={cart}
              removeFromCart={(itemId) => removeFromCart({ itemId })}
              clearCart={clearCart}
              onPlaceOrder={handlePlaceOrderFromUi}
              isPlacingOrder={isPlacingOrder}
            />

            {currentOrder && (
              <div className="rounded-2xl bg-white p-5 shadow-card space-y-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-green-100 text-green-700 text-xl">✅</span>
                  <div>
                    <p className="text-sm font-semibold text-green-700">Order created</p>
                    <p className="text-slate-700">Scan the QR code to view your order and pay.</p>
                  </div>
                </div>
                <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                  <span className="font-semibold text-slate-800">Order ID: {currentOrder.id}</span>
                  <span>Total: ${currentOrder.total}</span>
                  <span>Status: {currentOrder.status}</span>
                  <span>Payment: {currentOrder.paymentStatus}</span>
                </div>
                {currentOrder.qrUrl && (
                  <div className="flex items-center justify-center">
                    <img src={currentOrder.qrUrl} alt="Payment QR" className="h-40 w-40 rounded-xl border border-slate-200" />
                  </div>
                )}
                {currentOrder.orderUrl && (
                  <a
                    href={currentOrder.orderUrl}
                    className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-card transition hover:text-brand-700"
                  >
                    Open order page
                  </a>
                )}
              </div>
            )}

          </div>
        </section>
      </div>

      <div className="fixed bottom-4 left-4 z-40 flex flex-wrap items-center gap-3">
        <button
          ref={voiceButtonRef}
          onClick={handleVoiceButton}
          disabled={isConnecting}
          className={`flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-card transition ${
            isConnected
              ? 'bg-red-500 text-white hover:bg-red-600'
              : 'bg-brand-600 text-white hover:bg-brand-700'
          } ${isConnecting ? 'opacity-70 cursor-not-allowed' : ''}`}
        >
          {isConnecting ? 'Connecting…' : isConnected ? 'Stop Voice Session' : 'Start Voice Ordering'}
        </button>

        {enableDevTools && (
          <button
            onClick={() => setDevToolsOpen((prev) => !prev)}
            className={`flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold shadow-card transition ${
              devToolsOpen ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
            }`}
          >
            🛠️ Dev Tools
          </button>
        )}
      </div>

      {enableDevTools && (
        <DevTools
          isOpen={devToolsOpen}
          onClose={() => setDevToolsOpen(false)}
          getMenu={getMenu}
          setCategoryFilter={setCategoryFilter}
          addToCart={addToCartWithAnimation}
          removeFromCart={removeFromCart}
          viewCart={getCart}
          placeOrder={placeOrder}
          clearCart={clearCart}
          askAboutScreen={askAboutScreen}
        />
      )}
    </div>
  );
}

export default App;
