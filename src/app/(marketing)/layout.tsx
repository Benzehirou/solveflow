import { SiteHeader, SiteFooter } from "@/components/marketing/chrome";
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <><SiteHeader /><main>{children}</main><SiteFooter /></>;
}
