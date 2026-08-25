import { Header } from "@/components/chrome/Header";
import { Footer } from "@/components/chrome/Footer";

/** Every customer-facing page: glass rail on top, dense footer at the bottom. */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}
