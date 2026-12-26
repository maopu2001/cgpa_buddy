"use client";

import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { CircleArrowDown, Download } from "lucide-react";
import { toast } from "sonner";

interface DataExportImportProps {
  storageKey: string;
  fileName: string;
  label: string;
  inputType?: "builtin" | "custom" | "simple";
  className?: string;
}

const sharedTranscriptOptions = {
  includeSummaryPage: true,
  useSimpleFooter: true,
  centerHeaderText: true,
} as const;

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function DownloadSummary({
  storageKey,
  fileName,
  label,
  inputType = "builtin",
  className = "",
}: DataExportImportProps) {
  const handleDownload = async () => {
    if (inputType === "simple") {
      try {
        const saved = localStorage.getItem(storageKey);
        if (!saved) {
          toast.error("No saved data found to generate PDF.");
          return;
        }

        const parsed = JSON.parse(saved) as {
          semesters?: Array<{
            name: string;
            gpa: number;
            credits: number;
          }>;
        };

        const semesters = parsed.semesters ?? [];
        if (!Array.isArray(semesters) || semesters.length === 0) {
          toast.error("Simple data is invalid or empty.");
          return;
        }

        const [{ buildSimplePdf }, { simplePayloadSchema }] = await Promise.all(
          [import("@/lib/pdfSimple"), import("@/lib/pdfSchemas")],
        );

        const parsedSimple = simplePayloadSchema.safeParse({ semesters });
        if (!parsedSimple.success) {
          toast.error("Invalid request payload.");
          return;
        }

        const blob = await buildSimplePdf(parsedSimple.data);
        triggerBlobDownload(blob, fileName);

        toast.success("PDF downloaded successfully.");
      } catch {
        toast.error("Failed to download PDF.");
      }
      return;
    }

    if (inputType === "builtin") {
      try {
        const saved = localStorage.getItem(storageKey);

        if (!saved) {
          toast.error("No saved data found to generate PDF.");
          return;
        }

        const parsed = JSON.parse(saved) as {
          grades?: Record<string, number | null>;
          electives?: Record<string, string>;
          manualGPAs?: Record<string, number>;
          fixGPAMap?: Record<string, boolean>;
        };

        const grades = parsed.grades ?? {};
        if (!grades || typeof grades !== "object") {
          toast.error(
            "Saved data is invalid. Please re-export/import your data.",
          );
          return;
        }

        const sanitizedGrades = Object.fromEntries(
          Object.entries(grades).filter(([, value]) => value !== null),
        ) as Record<string, number>;

        const deptMatch = storageKey.match(/^rmstu-([a-z0-9]+)-cgpa-data$/i);
        const deptCode = deptMatch?.[1]?.toUpperCase();

        const payload = {
          grades: sanitizedGrades,
          electives: parsed.electives ?? {},
          manualGPAs: parsed.manualGPAs ?? {},
          fixGPAMap: parsed.fixGPAMap ?? {},
          ...(deptCode ? { deptCode } : {}),
        };

        const [
          { rmstu },
          { buildBuiltinReport },
          { renderTranscriptPdf },
          { builtinPayloadSchema },
        ] = await Promise.all([
          import("@/data/rmstu"),
          import("@/lib/pdfBuiltin"),
          import("@/lib/pdfRenderer"),
          import("@/lib/pdfSchemas"),
        ]);

        const parsedBuiltin = builtinPayloadSchema.safeParse(payload);
        if (!parsedBuiltin.success) {
          toast.error("Invalid request payload.");
          return;
        }

        const resolvedDeptCode = parsedBuiltin.data.deptCode.toUpperCase();
        if (!rmstu[resolvedDeptCode]?.semesters.length) {
          toast.error(
            `Unsupported or missing department data for deptCode: ${resolvedDeptCode}`,
          );
          return;
        }

        const completeReport = buildBuiltinReport(parsedBuiltin.data);
        const blob = await renderTranscriptPdf(completeReport, {
          headerLine1: "RANGAMATI SCIENCE AND TECHNOLOGY UNIVERSITY",
          headerLine2: "RANGAMATI - 4500, BANGLADESH",
          transcriptLabel: (semester) =>
            `Transcript for ${semester.yearLabel} ${semester.semesterLabel}`,
          departmentLabel: (report) => `Department of ${report.department.name}`,
          ...sharedTranscriptOptions,
        });
        triggerBlobDownload(blob, fileName);

        toast.success("PDF downloaded successfully.");
      } catch {
        toast.error("Failed to download PDF.");
      }
      return;
    }

    if (inputType === "custom") {
      try {
        const saved = localStorage.getItem(storageKey);
        if (!saved) {
          toast.error("No saved data found to generate PDF.");
          return;
        }

        const parsed = JSON.parse(saved) as {
          structure?: {
            semesters?: Array<{
              year: string;
              semester: string;
              code: string;
              courses: Array<{
                name: string;
                code: string;
                credit: number;
                type: "theory" | "lab" | "special";
              }>;
            }>;
          };
          grades?: Record<string, number | null>;
          manualGPAs?: Record<string, number>;
          fixGPAMap?: Record<string, boolean>;
        };

        const structure = parsed.structure;
        const semesters = structure?.semesters ?? [];
        if (!structure || !Array.isArray(semesters) || semesters.length === 0) {
          toast.error("Custom structure is missing or empty.");
          return;
        }

        const grades = parsed.grades ?? {};
        const sanitizedGrades = Object.fromEntries(
          Object.entries(grades).filter(([, value]) => value !== null),
        ) as Record<string, number>;

        const [
          { buildCustomReport },
          { renderTranscriptPdf },
          { customPayloadSchema },
        ] = await Promise.all([
          import("@/lib/pdfCustom"),
          import("@/lib/pdfRenderer"),
          import("@/lib/pdfSchemas"),
        ]);

        const parsedCustom = customPayloadSchema.safeParse({
          structure,
          grades: sanitizedGrades,
          manualGPAs: parsed.manualGPAs ?? {},
          fixGPAMap: parsed.fixGPAMap ?? {},
        });
        if (!parsedCustom.success) {
          toast.error("Invalid request payload.");
          return;
        }

        const completeReport = buildCustomReport(parsedCustom.data);
        const blob = await renderTranscriptPdf(completeReport, {
          headerLine1: "CGPA BUDDY CUSTOM REPORT",
          headerLine2: "(Semester Structure Defined by User)",
          transcriptLabel: (semester) =>
            `Transcript for ${semester.yearLabel} ${semester.semesterLabel}`,
          departmentLabel: () => "",
          ...sharedTranscriptOptions,
        });
        triggerBlobDownload(blob, fileName);

        toast.success("PDF downloaded successfully.");
      } catch {
        toast.error("Failed to download PDF.");
      }
      return;
    }

    toast.error("Unknown download type.");
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          className={cn("size-9 sm:w-fit gap-2", className)}
        >
          <CircleArrowDown className="h-4 w-4" />
          <span className="flex gap-1">
            <span>Download</span>
            <span className="hidden sm:inline">PDF</span>
          </span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-9/10 rounded-sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Download {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            This will download your Result Summary as a PDF file.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="ml-auto sm:w-3/5 w-full grid grid-cols-2 gap-2 h-10">
          <AlertDialogCancel className="h-full m-0">Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="h-full m-0 bg-green-600"
            onClick={handleDownload}
          >
            <Download className="h-4 w-4 mr-1" />
            Download
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
