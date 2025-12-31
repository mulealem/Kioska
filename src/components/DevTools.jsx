import { useMemo, useState } from 'react';

function DevTools({
  isOpen,
  onClose,
  getMenu,
  setCategoryFilter,
  addToCart,
  removeFromCart,
  viewCart,
  placeOrder,
  clearCart,
  askAboutScreen,
}) {
  const [selectedTool, setSelectedTool] = useState('get_menu');
  const [output, setOutput] = useState('');
  const [params, setParams] = useState({
    category: '',
    itemId: '',
    quantity: '1',
    question: '',
  });

  const tools = useMemo(
    () => [
      { id: 'get_menu', name: 'Get Menu', hasParams: true },
      { id: 'set_category_filter', name: 'Set Category Filter', hasParams: true },
      { id: 'add_to_cart', name: 'Add to Cart', hasParams: true },
      { id: 'remove_from_cart', name: 'Remove from Cart', hasParams: true },
      { id: 'get_cart', name: 'View Cart', hasParams: false },
      { id: 'place_order', name: 'Place Order', hasParams: false },
      { id: 'clear_cart', name: 'Clear Cart', hasParams: false },
      { id: 'ask_about_screen', name: 'Ask About Screen', hasParams: true },
    ],
    []
  );

  if (!isOpen) return null;

  const executeTool = () => {
    try {
      let result;
      switch (selectedTool) {
        case 'get_menu':
          result = getMenu({ category: params.category || undefined });
          break;
        case 'set_category_filter':
          result = setCategoryFilter({ category: params.category || undefined });
          break;
        case 'add_to_cart':
          result = addToCart({ itemId: params.itemId, quantity: parseInt(params.quantity, 10) || 1 });
          break;
        case 'remove_from_cart':
          result = removeFromCart({ itemId: params.itemId });
          break;
        case 'get_cart':
          result = viewCart({});
          break;
        case 'place_order':
          result = placeOrder({});
          break;
        case 'clear_cart':
          result = clearCart({});
          break;
        case 'ask_about_screen':
          if (typeof askAboutScreen !== 'function') {
            result = { error: 'askAboutScreen not wired (missing prop)' };
          } else {
            result = askAboutScreen({ question: params.question });
          }
          break;
        default:
          result = { error: 'Unknown tool' };
      }

      Promise.resolve(result)
        .then((resolved) => setOutput(JSON.stringify(resolved, null, 2)))
        .catch((error) => setOutput(`Error: ${error.message}`));
    } catch (error) {
      setOutput(`Error: ${error.message}`);
    }
  };

  return (
    <div className="fixed bottom-20 left-4 z-40 w-96 max-w-[95vw] rounded-2xl bg-white shadow-card">
      <div className="flex items-center justify-between rounded-t-2xl bg-slate-900 px-4 py-3 text-white">
        <h3 className="font-semibold">Developer Tools</h3>
        <button onClick={onClose} className="text-white/80 transition hover:text-white">✕</button>
      </div>

      <div className="space-y-3 p-4">
        <div className="space-y-1">
          <label className="text-sm font-semibold text-slate-700">Select Tool</label>
          <select
            value={selectedTool}
            onChange={(e) => setSelectedTool(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800 focus:border-brand-400 focus:outline-none"
          >
            {tools.map((tool) => (
              <option key={tool.id} value={tool.id}>
                {tool.name}
              </option>
            ))}
          </select>
        </div>

        {(selectedTool === 'get_menu' || selectedTool === 'set_category_filter') && (
          <div className="space-y-1">
            <label className="text-sm font-semibold text-slate-700">Category (optional)</label>
            <input
              type="text"
              placeholder="All, Burgers, Sides, Drinks"
              value={params.category}
              onChange={(e) => setParams({ ...params, category: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
            />
          </div>
        )}

        {(selectedTool === 'add_to_cart' || selectedTool === 'remove_from_cart') && (
          <div className="space-y-2">
            <div className="space-y-1">
              <label className="text-sm font-semibold text-slate-700">Item ID</label>
              <input
                type="text"
                placeholder="e.g. 1"
                value={params.itemId}
                onChange={(e) => setParams({ ...params, itemId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
              />
            </div>
            {selectedTool === 'add_to_cart' && (
              <div className="space-y-1">
                <label className="text-sm font-semibold text-slate-700">Quantity</label>
                <input
                  type="number"
                  placeholder="1"
                  value={params.quantity}
                  onChange={(e) => setParams({ ...params, quantity: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {selectedTool === 'ask_about_screen' && (
          <div className="space-y-1">
            <label className="text-sm font-semibold text-slate-700">Question</label>
            <input
              type="text"
              placeholder='e.g., "Where is the checkout button?"'
              value={params.question}
              onChange={(e) => setParams({ ...params, question: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
            />
            <p className="text-xs text-slate-500">Captures a screenshot of the current screen and asks Gemini.</p>
          </div>
        )}

        <button
          onClick={executeTool}
          className="w-full rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-brand-600"
        >
          Run Tool
        </button>

        {output && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-600">Output</p>
            <pre className="mt-1 max-h-48 overflow-auto text-xs text-slate-800">{output}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

export default DevTools;
