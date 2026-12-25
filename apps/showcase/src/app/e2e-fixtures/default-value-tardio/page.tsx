// P243.F4.T11: rota-fixture SO do e2e local. Em producao (`next build`/`next start`) ela responde 404, a menos que o
// e2e a ligue de proposito com E2E_FIXTURES=1. `force-dynamic`: a variavel e lida a cada pedido, nao congelada no build.
import { notFound } from "next/navigation";
import Fixture from "./Fixture";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default function DefaultValueTardioFixturePage() {
  if (process.env.NODE_ENV === "production" && process.env.E2E_FIXTURES !== "1") notFound();
  return <Fixture />;
}
