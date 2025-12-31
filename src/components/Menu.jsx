function Menu({ menu, addToCart }) {
  return (
    <div className="grid gap-3 sm:gap-4 grid-cols-[repeat(auto-fill,minmax(180px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
      {menu.map((item) => (
        <div
          key={item.id}
          data-menu-card
          data-item-id={item.id}
          className="group relative flex h-full flex-col rounded-2xl bg-white p-3 shadow-card transition hover:-translate-y-1"
        >
          <div className="overflow-hidden rounded-xl bg-gradient-to-br from-brand-100 via-white to-brand-50 shadow-inner">
            <div data-fly-image className="h-24 w-full">
              {item.image ? (
                <img
                  src={item.image}
                  alt={item.name}
                  loading="lazy"
                  className="h-full w-full object-contain p-2"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-4xl drop-shadow">
                  {getCategoryEmoji(item.category)}
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-1 flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-700">{item.category}</p>
              <p className="text-base font-bold text-slate-900">${item.price.toFixed(2)}</p>
            </div>
            <h3 className="text-base font-semibold text-slate-900">{item.name}</h3>
            {null}
            <div className="mt-auto flex items-center justify-end">
              <button
                data-add-button
                onClick={(e) => addToCart(item, e)}
                className="rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white shadow-card transition hover:bg-brand-600"
              >
                Add +
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function getCategoryEmoji(category) {
  const emojiMap = {
    Burgers: '🍔',
    Sides: '🍟',
    Salads: '🥗',
    Kids: '🧒',
    Desserts: '🍦',
    Drinks: '🥤',
  };
  return emojiMap[category] || '🍽️';
}

export default Menu;
