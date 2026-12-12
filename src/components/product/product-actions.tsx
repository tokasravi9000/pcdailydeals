import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AlertButton, SaveButton } from "./alert-save-buttons";

/**
 * Save + price alert for the product page. Reads the session, so it renders per request
 * inside a Suspense boundary while the rest of the page stays prerendered.
 */
export async function ProductActions({
  product,
  path,
}: {
  product: { id: string; name: string; lowestTotal: number | null; lowestEver: number | null; inStockCount: number };
  path: string;
}) {
  const user = await getCurrentUser();
  let saved = false;
  let existing: { target: number; pending: boolean } | null = null;
  let email: string | null = null;
  if (user) {
    const u = await db.user.findUnique({ where: { id: user.id }, select: { email: true, emailVerified: true } });
    email = u?.email ?? null;
    const [s, a] = await Promise.all([
      db.savedProduct.findUnique({ where: { userId_productId: { userId: user.id, productId: product.id } }, select: { productId: true } }),
      db.priceAlert.findFirst({
        where: {
          productId: product.id,
          status: { in: ["ACTIVE", "PENDING_CONFIRMATION"] },
          OR: [{ userId: user.id }, ...(u?.emailVerified ? [{ email: u.email }] : [])],
        },
        select: { targetPrice: true, status: true },
      }),
    ]);
    saved = Boolean(s);
    existing = a ? { target: a.targetPrice, pending: a.status === "PENDING_CONFIRMATION" } : null;
  }

  return (
    <>
      <SaveButton productId={product.id} saved={saved} signedIn={Boolean(user)} returnTo={path} />
      <AlertButton
        productId={product.id}
        productName={product.name}
        current={product.lowestTotal}
        lowestEver={product.lowestEver}
        inStock={product.inStockCount > 0}
        signedInEmail={email}
        existing={existing}
      />
    </>
  );
}
