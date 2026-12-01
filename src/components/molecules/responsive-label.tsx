/**
 * Libellé court quand la place manque, complet à partir de 1 024 px : en dessous,
 * le menu latéral réduit trop la page.
 */
export function ResponsiveLabel({ short, long }: { short: string; long: string }) {
  if (short === long) return long;
  return (
    <>
      <span className="lg:hidden">{short}</span>
      <span className="hidden lg:inline">{long}</span>
    </>
  );
}
