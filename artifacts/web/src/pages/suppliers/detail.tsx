import { useGetSupplier } from "@workspace/api-client-react";
import { Link } from "wouter";
import { ArrowLeft, Building2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

export default function SupplierDetail({ params }: { params: { supplierId: string } }) {
  const { data: supplierDetail, isLoading, error } = useGetSupplier(params.supplierId);

  if (isLoading) return <div className="p-8">Loading...</div>;
  if (error || !supplierDetail) return <div className="p-8">Error loading supplier.</div>;

  const supplier = supplierDetail.supplier; // Unwrap

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
          <Link href="/suppliers" className="hover:text-foreground transition-colors flex items-center">
            <ArrowLeft className="h-3 w-3 mr-1" /> Suppliers
          </Link>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
          <Building2 className="h-6 w-6 text-primary" />
          {supplier.name}
        </h1>
        <p className="text-sm font-mono text-muted-foreground">ID: {supplier.supplierId}</p>
      </div>
      <div className="p-6">
        <div className="text-center py-12 border rounded-lg bg-white shadow-sm text-muted-foreground">
          <p>Supplier 360 detailed view under construction.</p>
        </div>
      </div>
    </div>
  );
}