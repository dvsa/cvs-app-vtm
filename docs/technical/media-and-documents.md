---
okf:
  type: concept
description: How VTM downloads generated documents and the photos and videos captured in VTA.
---

# Media and documents

VTM does not store files. It asks the document retrieval endpoint for them when the user selects a download link.

## Generated documents

Plates, letters, ADR certificates and test certificates come from `/v1/document-retrieval`. The query parameters identify the document. The `retrieve-document` directive makes the call and `DocumentsService` saves the PDF.

Generating a document is a separate request from downloading it. A new document may not be available straight away.

## Test media

Media captured in VTA is stored as ZIP files, one for each category.

| Category | Contents | Service |
| --- | --- | --- |
| `defects` | Photos and videos for dangerous defects | `DefectMediaService` |
| `adas` | ADAS defect images, behind a flag | `DefectMediaService` |
| `approvals` | Media for IVA and MSVA tests | `TestResultMediaService` |
| `iac`, `mac` | Certificate photos for IVA and MSVA tests | `TestResultMediaService` |
| `vtg15` | VTG15 scans | `TestResultMediaService` |

```mermaid
sequenceDiagram
    participant V as VTM
    participant A as Document retrieval
    participant S as File storage
    V->>A: Ask for a test's category
    A->>V: Signed address
    V->>S: Download the ZIP
    V->>V: Pick out the files needed
```

VTM keeps downloaded ZIPs in memory, so opening a second file from the same test is quick. It uses JSZip to take one defect's files out of the full archive.

## When media is missing

- **Expired.** Defect media is treated as deleted 15 months after the test ended. Approval media has its own periods, set in `src/app/components/approval-media-download`.
- **Never captured.** VTA records a reason when a tester could not capture media, and VTM shows it.
- **Failed.** Downloads that set `HANDLE_MEDIA_DOWNLOAD_ERRORS` show a message instead of the error page.
