import { useGetException, useUpdateException } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, X, Search, FileText, AlertTriangle, MessageSquare, Clock, ArrowRight } from "lucide-react";
import { StatusBadge, SeverityBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function ExceptionDetail({ params }: { params: { exceptionId: string } }) {
  const [, setLocation] = useLocation();
  const { data: detail, isLoading, error } = useGetException(params.exceptionId);
  const updateException = useUpdateException();

  if (isLoading) {
    return <div className="p-8 space-y-6 animate-pulse">
      <div className="h-12 w-1/3 bg-muted rounded" />
      <div className="h-64 bg-muted rounded" />
    </div>;
  }

  if (error || !detail) return <div className="p-8 text-red-600">Failed to load Exception</div>;

  const { item, explanation, linkedInvoice, allowedTransitions } = detail;
  
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: item.currency, minimumFractionDigits: 2 }).format(val);
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10 shadow-sm">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
              <Link href="/exceptions" className="hover:text-foreground transition-colors flex items-center">
                <ArrowLeft className="h-3 w-3 mr-1" /> Exceptions
              </Link>
              <span>/</span>
              <span className="font-mono uppercase">{item.market}</span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-3">
              {item.title}
            </h1>
            <div className="flex gap-2 mt-2">
              <SeverityBadge severity={item.severity} />
              <StatusBadge status={item.status} />
              <span className="text-xs bg-muted px-2 py-0.5 rounded font-mono text-muted-foreground">ID: {item.id}</span>
            </div>
          </div>
          
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setLocation(`/reconciliation/${item.invoiceKey}`)}>
              View Reconciliation
            </Button>
            {allowedTransitions.includes('DISPUTE') && (
              <Button onClick={() => setLocation(`/disputes/new?exceptionId=${item.id}`)} className="bg-zinc-900 hover:bg-zinc-800">
                Raise Dispute
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1400px] mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column - Details */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="border-b bg-muted/20 pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-primary" />
                Rule Trigger Explanation
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="mb-6 pb-6 border-b">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">Rule</h3>
                <Link href={`/rules/${item.ruleId}`} className="text-primary font-medium hover:underline text-lg">
                  {item.ruleName} (v{explanation.ruleVersion})
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-6 text-center">
                <div className="bg-red-50/50 rounded-lg p-4 border border-red-100">
                  <div className="text-xs font-semibold text-red-800 uppercase tracking-wider mb-1">Variance</div>
                  <div className="text-2xl font-bold text-red-600 tnum">{formatCurrency(explanation.variance || 0)}</div>
                </div>
                <div className="bg-zinc-50 rounded-lg p-4 border">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Actual (Billed)</div>
                  <div className="text-xl font-bold text-zinc-700 tnum">{formatCurrency(explanation.actual || 0)}</div>
                </div>
                <div className="bg-green-50/50 rounded-lg p-4 border border-green-100">
                  <div className="text-xs font-semibold text-green-800 uppercase tracking-wider mb-1">Expected</div>
                  <div className="text-xl font-bold text-green-700 tnum">{formatCurrency(explanation.expected || 0)}</div>
                </div>
              </div>

              <div className="bg-zinc-900 rounded-lg p-4 font-mono text-sm text-green-400 overflow-x-auto">
                <div className="text-zinc-500 mb-2">// Executed Formula</div>
                <div>{explanation.formula}</div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-8">
                <div>
                  <h4 className="text-sm font-semibold mb-3 text-muted-foreground border-b pb-2">Inputs</h4>
                  <ul className="space-y-2 text-sm font-mono">
                    {explanation.inputs.map((inp, i) => (
                      <li key={i} className="flex justify-between">
                        <span className="text-zinc-500">{inp.name}:</span>
                        <span>{inp.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-semibold mb-3 text-muted-foreground border-b pb-2">Intermediates</h4>
                  <ul className="space-y-2 text-sm font-mono">
                    {explanation.intermediateValues.map((inp, i) => (
                      <li key={i} className="flex justify-between">
                        <span className="text-zinc-500">{inp.name}:</span>
                        <span>{inp.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Action Panel */}
          <Card>
            <CardHeader>
              <CardTitle>Decision Panel</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" className="border-red-200 text-red-700 hover:bg-red-50">
                  <X className="w-4 h-4 mr-2" /> Mark False Positive
                </Button>
                <Button variant="outline">
                  Request Info
                </Button>
                <Button variant="outline">
                  Escalate
                </Button>
                <Button className="ml-auto" onClick={() => setLocation(`/disputes/new?exceptionId=${item.id}`)}>
                  Proceed to Dispute <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Context */}
        <div className="space-y-6">
          {linkedInvoice && (
            <Card>
              <CardHeader className="py-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" /> Source Invoice
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-2 text-sm">
                <div className="flex justify-between border-b pb-2">
                  <span className="text-muted-foreground">Invoice No:</span>
                  <Link href={`/invoices/${linkedInvoice.invoiceKey}`} className="font-medium hover:underline text-primary">
                    {linkedInvoice.invoiceNumber}
                  </Link>
                </div>
                <div className="flex justify-between border-b pb-2">
                  <span className="text-muted-foreground">Supplier:</span>
                  <span className="font-medium">{linkedInvoice.supplierName}</span>
                </div>
                <div className="flex justify-between pb-2">
                  <span className="text-muted-foreground">Status:</span>
                  <StatusBadge status={linkedInvoice.status} size="sm" />
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="py-4 border-b">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4" /> Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="space-y-0">
                {detail.timeline.map((evt, i) => (
                  <div key={evt.id} className="flex gap-3 p-4 border-b last:border-0 relative">
                    {/* timeline line */}
                    {i !== detail.timeline.length - 1 && <div className="absolute left-6 top-8 bottom-0 w-px bg-border" />}
                    <div className="mt-1 flex-none w-4 h-4 rounded-full border-2 border-primary bg-background z-10" />
                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-1">
                        <p className="text-sm font-medium">{evt.title}</p>
                        <span className="text-xs text-muted-foreground">{new Date(evt.at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{evt.actor} • {evt.kind}</p>
                      {evt.detail && <p className="text-xs mt-1 p-2 bg-muted rounded italic">{evt.detail}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}