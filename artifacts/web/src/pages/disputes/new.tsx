import { useCreateDispute } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, Plus, UploadCloud } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

export default function DisputeNew() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const exceptionId = searchParams.get("exceptionId") || "";
  
  const createDispute = useCreateDispute();
  const { toast } = useToast();
  
  const [formData, setFormData] = useState({
    supplierId: "SUP-001", // Default for demo
    exceptionIds: exceptionId ? [exceptionId] : [],
    narrative: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.exceptionIds.length === 0) {
      toast({ title: "Error", description: "Select at least one exception.", variant: "destructive" });
      return;
    }
    try {
      const result = await createDispute.mutateAsync({ data: formData });
      toast({ title: "Dispute Created", description: `Draft dispute ${result.dispute.id} created.` });
      setLocation(`/disputes/${result.dispute.id}`);
    } catch (err) {
      toast({ title: "Error", description: "Failed to create dispute.", variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Raise New Dispute</h1>
            <p className="text-sm text-muted-foreground">Compile evidence and draft dispute narrative.</p>
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[800px] mx-auto w-full">
        <form onSubmit={handleSubmit}>
          <Card>
            <CardHeader>
              <CardTitle>Dispute Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              
              <div className="space-y-2">
                <label className="text-sm font-medium">Supplier</label>
                <Input value={formData.supplierId} onChange={e => setFormData({...formData, supplierId: e.target.value})} placeholder="Supplier ID (e.g. SUP-001)" />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex justify-between">
                  <span>Linked Exceptions</span>
                  <Button type="button" variant="link" size="sm" className="h-auto p-0"><Plus className="h-3 w-3 mr-1"/> Add</Button>
                </label>
                {formData.exceptionIds.length > 0 ? (
                  <div className="bg-muted/50 p-3 rounded border">
                    {formData.exceptionIds.map(id => (
                      <div key={id} className="flex justify-between items-center text-sm">
                        <span className="font-mono text-primary">{id}</span>
                        <span className="text-muted-foreground cursor-pointer hover:text-red-500">Remove</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground italic bg-muted/20 p-4 rounded border border-dashed">
                    No exceptions linked. A dispute requires at least one exception.
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex justify-between">
                  <span>Narrative</span>
                </label>
                <Textarea 
                  rows={6} 
                  placeholder="Explain the basis for the dispute..." 
                  value={formData.narrative}
                  onChange={e => setFormData({...formData, narrative: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Additional Evidence</label>
                <div className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors cursor-pointer">
                  <UploadCloud className="h-6 w-6 mb-2 text-zinc-400" />
                  <p className="text-sm">Click to upload supporting documents</p>
                </div>
              </div>

            </CardContent>
            <CardFooter className="flex justify-between border-t p-6 bg-zinc-50 rounded-b-xl">
              <Button type="button" variant="ghost" onClick={() => window.history.back()}>Cancel</Button>
              <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={createDispute.isPending}>
                {createDispute.isPending ? "Creating..." : "Save as Draft"}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </div>
    </div>
  );
}