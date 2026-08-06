import { useListUploads, useCreateUpload } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Upload, Plus, FileText, CheckSquare, AlertTriangle, Search } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export default function Uploads() {
  const { data: uploads, isLoading, error } = useListUploads({});
  const [, setLocation] = useLocation();

  if (isLoading) {
    return <div className="p-8 space-y-6">
      <div className="h-8 w-48 bg-muted animate-pulse rounded" />
      <div className="h-64 w-full bg-muted animate-pulse rounded" />
    </div>;
  }

  if (error || !uploads) {
    return (
      <div className="p-8">
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>Failed to load uploads.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-[1400px] mx-auto space-y-6">
      <div className="flex justify-between items-center pb-4 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Upload className="h-6 w-6 text-primary" />
            Upload Centre
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Manage data intake, OCR routing, and manual uploads.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">DQ Matrix</Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-2 h-4 w-4" />
                New Upload
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Manual Upload</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="border-2 border-dashed rounded-lg p-12 flex flex-col items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors">
                  <Upload className="h-8 w-8 mb-4 text-zinc-400" />
                  <p>Drag and drop files here, or click to browse</p>
                  <p className="text-xs mt-2">Supports PDF, CSV, XLSX</p>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File / Batch ID</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[150px]">Progress</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {uploads.map((upload) => (
              <TableRow key={upload.id} className="cursor-pointer hover:bg-muted/50">
                <TableCell>
                  <div className="font-medium text-sm text-foreground flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    {upload.fileName}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground mt-1">{upload.id}</div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{upload.source.replace('_', ' ')}</TableCell>
                <TableCell className="font-mono text-sm uppercase">{upload.market}</TableCell>
                <TableCell className="text-sm truncate max-w-[150px]">{upload.supplierName || "-"}</TableCell>
                <TableCell>
                  <StatusBadge status={upload.status} />
                  {upload.errorCount > 0 && (
                    <span className="inline-flex items-center ml-2 text-xs font-medium text-red-600">
                      <AlertTriangle className="mr-1 h-3 w-3" />
                      {upload.errorCount}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1.5">
                    <Progress value={upload.progressPct} className="h-1.5" />
                    <span className="text-[10px] text-muted-foreground">{upload.documentCount} docs</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(upload.uploadedAt).toLocaleString()}
                </TableCell>
                <TableCell className="text-right">
                  {upload.nextAction === "MAP" && (
                    <Button size="sm" variant="outline" className="border-amber-200 text-amber-700 hover:bg-amber-50" onClick={() => setLocation(`/mappings/${upload.id}`)}>
                      Map Data
                    </Button>
                  )}
                  {upload.nextAction === "OCR" && (
                    <Button size="sm" variant="outline" className="border-blue-200 text-blue-700 hover:bg-blue-50">
                      Review OCR
                    </Button>
                  )}
                  {!upload.nextAction && (
                    <Button size="sm" variant="ghost">View</Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}