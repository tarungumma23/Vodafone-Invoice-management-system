import { useGetSite } from "@workspace/api-client-react";
import { Link } from "wouter";
import { ArrowLeft, MapPin } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SiteDetail({ params }: { params: { siteId: string } }) {
  const { data: siteDetail, isLoading, error } = useGetSite(params.siteId);

  if (isLoading) return <div className="p-8 animate-pulse"><div className="h-8 w-64 bg-muted mb-6" /><div className="h-64 bg-muted rounded" /></div>;
  if (error || !siteDetail) return <div className="p-8 text-red-500">Error loading site.</div>;

  const site = siteDetail.site; // unpack from wrapper

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
          <Link href="/sites" className="hover:text-foreground transition-colors flex items-center">
            <ArrowLeft className="h-3 w-3 mr-1" /> Sites
          </Link>
          <span>/</span>
          <span className="font-mono uppercase">{site.market}</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
          <MapPin className="h-6 w-6 text-primary" />
          {site.name}
          <StatusBadge status={site.status} />
        </h1>
        <p className="text-sm font-mono text-muted-foreground">KEY: {site.siteId}</p>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1400px] mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Meters & Inventory</CardTitle>
            </CardHeader>
            <CardContent>
              {siteDetail.meters?.length === 0 ? (
                <p className="text-muted-foreground text-sm">No meters associated with this site.</p>
              ) : (
                <div className="space-y-4">
                  {siteDetail.meters?.map((m, i) => (
                    <div key={i} className="flex justify-between items-center p-4 border rounded-lg bg-white">
                      <div>
                        <p className="font-mono font-bold text-sm">{m.identifier}</p>
                        <p className="text-xs text-muted-foreground uppercase">{m.identifierType}</p>
                      </div>
                      <StatusBadge status={m.status} size="sm" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}