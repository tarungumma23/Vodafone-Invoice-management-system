import {
  getListRulesQueryKey,
  RuleInputCategory,
  RuleInputSeverity,
  useCreateRule,
  useGetSession,
  useListRules,
} from "@workspace/api-client-react";
import type { RuleInput } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge, SeverityBadge } from "@/components/ui/status-badge";
import { Settings2, Plus, Filter, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";

const CATEGORY_OPTIONS = [
  { value: RuleInputCategory.BILLING, label: "Billing" },
  { value: RuleInputCategory.CONSUMPTION, label: "Consumption" },
  { value: RuleInputCategory.COST, label: "Cost" },
  { value: RuleInputCategory.TAX, label: "Tax" },
  { value: RuleInputCategory.PERIOD, label: "Period" },
  { value: RuleInputCategory.DATA_QUALITY, label: "Data quality" },
  { value: RuleInputCategory.LEDGER, label: "Ledger" },
] as const;

const SEVERITY_OPTIONS = [
  { value: RuleInputSeverity.CRITICAL, label: "Critical" },
  { value: RuleInputSeverity.HIGH, label: "High" },
  { value: RuleInputSeverity.MEDIUM, label: "Medium" },
  { value: RuleInputSeverity.LOW, label: "Low" },
] as const;

type RuleForm = Pick<RuleInput, "name" | "description" | "category" | "formula" | "severity"> & {
  inputs: string;
};

const INITIAL_FORM: RuleForm = {
  name: "",
  description: "",
  category: RuleInputCategory.BILLING,
  formula: "",
  severity: RuleInputSeverity.MEDIUM,
  inputs: "",
};

function errorMessage(error: unknown): string {
  const value = error as { data?: { error?: string; detail?: string; reason?: string }; message?: string };
  return value?.data?.error ?? value?.data?.detail ?? value?.data?.reason ?? value?.message ?? "The API rejected the new rule.";
}

export default function Rules() {
  const [, setLocation] = useLocation();
  const { data: session } = useGetSession();
  const { data: rules, isLoading } = useListRules({});
  const createRule = useCreateRule();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<RuleForm>(INITIAL_FORM);
  const canCreate = Boolean(
    session &&
      !session.scopes.readOnly &&
      session.scopes.permissions.includes("route:/rules") &&
      (session.scopes.permissions.includes("rules:edit") || session.persona === "ADMIN"),
  );

  const resetForm = () => setForm(INITIAL_FORM);
  const updateForm = <K extends keyof RuleForm>(field: K, value: RuleForm[K]) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submitRule = async () => {
    const data: RuleInput = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      formula: form.formula.trim(),
      severity: form.severity,
      inputs: form.inputs
        .split(/[\n,]/)
        .map((input) => input.trim())
        .filter(Boolean),
    };

    try {
      const created = await createRule.mutateAsync({ data });
      await queryClient.invalidateQueries({ queryKey: getListRulesQueryKey({}) });
      setDialogOpen(false);
      resetForm();
      toast({
        title: "Rule draft created",
        description: `${created.rule.ruleId} is ready for testing and approval.`,
      });
      setLocation(`/rules/${created.rule.ruleId}`);
    } catch (error) {
      toast({ title: "Rule creation failed", description: errorMessage(error), variant: "destructive" });
    }
  };

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings2 className="h-6 w-6 text-primary" />
            Business Rules
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Configure automated validation and reconciliation logic.</p>
        </div>
        <div className="flex gap-2">
          <Button
            className="bg-primary hover:bg-primary/90"
            onClick={() => setDialogOpen(true)}
            disabled={!canCreate}
            title={canCreate ? "Create a draft business rule" : "Switch to the Rule Manager or Administrator persona to create rules"}
            data-testid="button-new-rule"
          >
            <Plus className="mr-2 h-4 w-4" />
            New Rule
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search rule ID, name, or condition..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="border-dashed">
            <Filter className="mr-2 h-4 w-4" />
            Category
          </Button>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rule ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Last Run</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : rules?.map((rule) => (
              <TableRow key={rule.ruleId} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/rules/${rule.ruleId}`)}>
                <TableCell>
                  <div className="font-mono text-sm text-primary">{rule.ruleId}</div>
                  <div className="text-[10px] text-muted-foreground">v{rule.version}</div>
                </TableCell>
                <TableCell className="font-medium text-sm">{rule.name}</TableCell>
                <TableCell><span className="text-xs uppercase bg-muted px-2 py-1 rounded">{rule.category}</span></TableCell>
                <TableCell><SeverityBadge severity={rule.severity} /></TableCell>
                <TableCell><StatusBadge status={rule.status} size="sm" /></TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {rule.lastRun ? new Date(rule.lastRun.at).toLocaleDateString() : '-'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && createRule.isPending) return;
          setDialogOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create business rule</DialogTitle>
            <DialogDescription>
              Create a draft rule, then test it before submitting it for approval. Formula syntax follows the existing rule library.
            </DialogDescription>
          </DialogHeader>
          <form
            id="create-rule-form"
            className="grid gap-4 py-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submitRule();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="rule-name">Rule name</Label>
              <Input
                id="rule-name"
                placeholder="e.g. Billed amount exceeds expected cost"
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                data-testid="input-rule-name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-description">Description</Label>
              <Textarea
                id="rule-description"
                placeholder="Explain what this rule protects and when it should flag an invoice."
                value={form.description}
                onChange={(event) => updateForm("description", event.target.value)}
                data-testid="input-rule-description"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={form.category} onValueChange={(value) => updateForm("category", value as RuleForm["category"])}>
                  <SelectTrigger data-testid="select-rule-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Severity</Label>
                <Select value={form.severity} onValueChange={(value) => updateForm("severity", value as RuleForm["severity"])}>
                  <SelectTrigger data-testid="select-rule-severity"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SEVERITY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-formula">Formula</Label>
              <Textarea
                id="rule-formula"
                className="font-mono text-sm"
                placeholder="e.g. billed_amount > expected_amount * (1 + tolerance_pct / 100)"
                value={form.formula}
                onChange={(event) => updateForm("formula", event.target.value)}
                data-testid="input-rule-formula"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-inputs">Inputs <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input
                id="rule-inputs"
                placeholder="Comma- or line-separated fields, e.g. billed_amount, expected_amount"
                value={form.inputs}
                onChange={(event) => updateForm("inputs", event.target.value)}
                data-testid="input-rule-inputs"
              />
            </div>
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={createRule.isPending}>Cancel</Button>
            <Button
              type="submit"
              form="create-rule-form"
              disabled={!form.name.trim() || !form.description.trim() || !form.formula.trim() || createRule.isPending}
              data-testid="button-submit-rule"
            >
              {createRule.isPending ? "Creating draft..." : "Create draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}