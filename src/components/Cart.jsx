function Cart({ cart, removeFromCart, clearCart, onPlaceOrder, isPlacingOrder = false }) {
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const hasItems = cart.length > 0;

  return (
    <div className="rounded-2xl bg-white p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-600">Your Order</p>
          <h3 className="text-xl font-bold text-slate-900">{hasItems ? `${itemCount} item${itemCount > 1 ? 's' : ''}` : 'No items yet'}</h3>
        </div>
        {hasItems && (
          <button
            onClick={clearCart}
            disabled={isPlacingOrder}
            className={`rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 ${
              isPlacingOrder ? 'opacity-60 cursor-not-allowed' : ''
            }`}
          >
            Clear
          </button>
        )}
      </div>

      {!hasItems ? (
        <p className="rounded-xl bg-slate-50 p-4 text-slate-600">Add items from the menu to get started.</p>
      ) : (
        <>
          <div className="space-y-3">
            {cart.map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                <div>
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <p className="text-sm text-slate-600">Qty: {item.quantity}</p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-semibold text-slate-900">${(item.price * item.quantity).toFixed(2)}</p>
                  <button
                    onClick={() => removeFromCart(item.id)}
                    disabled={isPlacingOrder}
                    className={`rounded-full bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-card transition hover:text-red-600 ${
                      isPlacingOrder ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
            <div>
              <p className="text-sm text-slate-200">Total</p>
              <p className="text-2xl font-bold">${total.toFixed(2)}</p>
            </div>
            <button
              onClick={onPlaceOrder}
              disabled={!hasItems || isPlacingOrder}
              aria-busy={isPlacingOrder}
              className={`rounded-full bg-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-brand-600 ${
                isPlacingOrder ? 'opacity-80 cursor-not-allowed' : ''
              }`}
            >
              {isPlacingOrder ? 'Placing order…' : 'Place Order'}
            </button>
          </div>
        </>
      )}

      <p className="mt-3 text-xs font-medium text-slate-500">Tip: say "Place my order" when voice is connected.</p>
    </div>
  );
}

export default Cart;
