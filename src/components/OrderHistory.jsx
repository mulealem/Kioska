function OrderHistory({ orders = [] }) {
  if (!Array.isArray(orders) || orders.length === 0) return null;

  const getOrderLink = (order) => {
    if (order?.orderUrl) return order.orderUrl;
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.set('orderId', String(order.id));
    url.searchParams.delete('payment');
    return url.toString();
  };

  return (
    <div className="rounded-2xl bg-white p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-600">Recent Orders</p>
          <h3 className="text-lg font-bold text-slate-900">History</h3>
        </div>
        <span className="text-xs font-semibold text-slate-500">{orders.length} total</span>
      </div>

      <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
        {orders
          .slice()
          .reverse()
          .map((order) => (
            <div key={order.id} className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Order {order.id}</p>
                  <p className="text-xs text-slate-500">
                    {order.timestamp ? new Date(order.timestamp).toLocaleString() : '—'}
                  </p>
                </div>
                <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">{order.status}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm text-slate-700">
                <span>{Array.isArray(order.items) ? order.items.length : 0} item(s)</span>
                <span className="font-semibold">${order.total ?? '0.00'}</span>
              </div>

              {getOrderLink(order) && (
                <a
                  href={getOrderLink(order)}
                  className="mt-3 inline-flex w-full items-center justify-center rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-card transition hover:text-brand-700"
                >
                  Open order (QR + Pay)
                </a>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}

export default OrderHistory;
