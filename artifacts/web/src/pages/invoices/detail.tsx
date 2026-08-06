import { useGetInvoice } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ExternalLink, Calculator, ShieldAlert, History, MapPin, Search } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function InvoiceDetail({ params }: { params: { invoiceId: string } }) {
  const [, setLocation] = useLocation();
  const { data: invoice, isLoading, error } = useGetInvoice(params.invoiceId);

  if (isLoading) {
    return <div className="p-8 space-y-6">
      <div className="h-8 w-64 bg-muted animate-pulse rounded" />
      <div className="h-32 w-full bg-muted animate-pulse rounded" />
    </div>;
  }

  if (error || !invoice) {
    return <div className="p-8">Error loading invoice {params.invoiceId}</div>;
  }

  const summary = invoice.summary;
  const currency = summary.currency;

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits: 2 }).format(val);
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
              <Link href="/invoices" className="hover:text-foreground hover:underline transition-colors flex items-center">
                <ArrowLeft className="h-3 w-3 mr-1" />
                Invoices
              </Link>
              <span>/</span>
              <span className="font-mono">{summary.market}</span>
              <span>/</span>
              <Link href={`/suppliers/${summary.supplierId}`} className="hover:text-foreground hover:underline transition-colors">
                {summary.supplierName}
              </Link>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
              {summary.invoiceNumber}
              <StatusBadge status={summary.status} />
            </h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setLocation(`/reconciliation/${summary.invoiceKey}`)}>
              <Calculator className="mr-2 h-4 w-4" />
              Reconciliation
            </Button>
            <Button>
              Actions
            </Button>
          </div>
        </div>

        {/* Totals Band */}
        <div className="flex gap-8 bg-zinc-50 p-4 rounded-lg border">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Gross Total</p>
            <p className="text-xl font-bold tnum">{formatCurrency(summary.grossTotal)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Net</p>
            <p className="text-lg font-medium text-muted-foreground tnum">{formatCurrency(summary.netTotal)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Tax</p>
            <p className="text-lg font-medium text-muted-foreground tnum">{formatCurrency(summary.taxTotal)}</p>
          </div>
          <div className="border-l pl-8 ml-auto">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Calculated Expected</p>
            <div className="flex items-center gap-2">
              <p className="text-xl font-bold text-zinc-600 tnum">{formatCurrency(summary.grossTotal - (invoice.controlVariance || 0))}</p>
              {invoice.controlVariance !== 0 && (
                <span className={`text-sm font-bold tnum ${invoice.controlVariance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {invoice.controlVariance > 0 ? '+' : ''}{formatCurrency(invoice.controlVariance)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1400px] mx-auto w-full">
        <Tabs defaultValue="charges" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="charges">Charges</TabsTrigger>
            <TabsTrigger value="sites">Sites ({invoice.sites.length})</TabsTrigger>
            <TabsTrigger value="exceptions" className={invoice.exceptions.length > 0 ? "text-red-600" : ""}>
              Exceptions ({invoice.exceptions.length})
            </TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="audit">Audit</TabsTrigger>
          </TabsList>

          <TabsContent value="charges" className="space-y-4">
            {invoice.controlVariance > 0 && (
              <Alert variant="destructive">
                <ShieldAlert className="h-4 w-4" />
                <AlertTitle>Control Variance</AlertTitle>
                <AlertDescription>
                  The sum of line charges does not match the header gross total. 
                  Variance: {formatCurrency(invoice.controlVariance)}
                </AlertDescription>
              </Alert>
            )}

            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Site/Meter</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoice.charges.map((charge) => (
                    <TableRow key={charge.chargeKey}>
                      <TableCell><span className="text-xs uppercase bg-muted px-2 py-1 rounded">{charge.chargeType}</span></TableCell>
                      <TableCell className="max-w-[300px] truncate">{charge.description}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{charge.siteName || charge.meterId || "-"}</TableCell>
                      <TableCell className="text-right tnum">
                        {charge.quantity ? `${charge.quantity} ${charge.unit || ''}` : '-'}
                      </TableCell>
                      <TableCell className="text-right tnum">
                        {charge.rate ? formatCurrency(charge.rate) : '-'}
                      </TableCell>
                      <TableCell className="text-right font-medium tnum">
                        {formatCurrency(charge.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          <TabsContent value="exceptions">
            {invoice.exceptions.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-lg border">
                <ShieldAlert className="h-12 w-12 text-zinc-200 mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">No exceptions found for this invoice.</p>
              </div>
            ) : (
              <div className="grid gap-4">
                {invoice.exceptions.map(ex => (
                  <Card key={ex.id} className="cursor-pointer hover:border-red-300 transition-colors" onClick={() => setLocation(`/exceptions/${ex.id}`)}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <StatusBadge variant="error">{ex.severity}</StatusBadge>
                        <div>
                          <h4 className="font-semibold text-sm">{ex.ruleName}</h4>
                          <p className="text-sm text-muted-foreground">{ex.title}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-red-600 tnum">{formatCurrency(ex.deltaAmount || 0)}</div>
                        <StatusBadge status={ex.status} size="sm" className="mt-1" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

        </Tabs>
      </div>
    </div>
  );
}