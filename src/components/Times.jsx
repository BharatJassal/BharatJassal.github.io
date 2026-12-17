// Newsreader draws the multiplication sign small and low. Inside serif text, borrow the sans one.
export function fx(text) {
  const s = String(text);
  if (!s.includes('×')) return s;
  return s.split('×').flatMap((part, i, all) =>
    i < all.length - 1
      ? [
          part,
          <span className="x" key={i}>
            ×
          </span>,
        ]
      : [part],
  );
}
