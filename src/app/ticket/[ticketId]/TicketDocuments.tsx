import React, { useState, useEffect, memo } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Autocomplete,
  Box,
  Paper,
  Typography,
  Button,
  CircularProgress,
  Tooltip,
  IconButton,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import DeleteIcon from "@mui/icons-material/Delete";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import { axiosInstance } from "@/apis/config/axiosConfig";
import { Utility } from "@/utils";
import type { AppDispatch, RootState } from "@/redux/store";
import Toast from "../../components/common/Toast";

const COMMON_DOCUMENT_NAMES = [
  "Aadhaar Front",
  "Aadhaar Back",
  "PAN Card",
  "Bank Statement",
  "Salary Slip",
  "ITR",
  "Form 16",
  "Form 26 AS",
  "Computation of Income",
  "Financials",
  "GST",
  "Udhyam Certificate",
  "Photo",
  "Current Address Proof",
  "Cancel Cheque",
  "Certificate",
  "Property Papers",
  "Allotment Letter",
  "Title Deed",
  "Ownership Proof",
  "Co-Applicant Aadhaar Front",
  "Co-Applicant Aadhaar Back",
  "Co-Applicant PAN",
];

const TicketDocuments = ({
  isMobile,
  isTab,
  isIpad,
  documents,
  customerId,
  applicationId,
  ticketId,
  onDocumentUploaded,
  onRequireExpectedDate,
  onCreateHistory,
}: any) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [showAttachment, setShowAttachment] = useState<Record<string, boolean>>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState("");
  const [uploadDocName, setUploadDocName] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const [editingDoc, setEditingDoc] = useState<any | null>(null);
  const [editDocName, setEditDocName] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editFilePreview, setEditFilePreview] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [deletingDoc, setDeletingDoc] = useState<any | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);
  const itemsPerPage = 3;

  const dispatch: AppDispatch = useDispatch();
  const { toast } = useSelector((state: RootState) => state.toast);
  const { capitalizeFirstLetter, decodedToken, toastAndNavigate } = Utility();
  const userRole = String(decodedToken()?.role || "").trim().toLowerCase();
  const canDeleteDocument = ["admin", "super admin", "operations"].includes(userRole);

  const toggleAttachment = (docKey: string) => {
    setShowAttachment((prev) => ({
      ...prev,
      [docKey]: !prev[docKey],
    }));
  };

  const getDocumentDisplayName = (doc: any) =>
    doc?.document_name?.trim() ||
    capitalizeFirstLetter(doc?.type) ||
    "Unknown Document";

  const totalPages = Math.max(1, Math.ceil(documents.length / itemsPerPage));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * itemsPerPage;
  const displayedDocuments = documents.slice(
    startIndex,
    startIndex + itemsPerPage
  );

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const validatePickedFile = (file: File): boolean => {
    if (!navigator.onLine) {
      toastAndNavigate(dispatch, true, "error", "You are offline. Please check your internet connection.");
      return false;
    }

    // Check file size limit (10MB = 10,485,760 bytes)
    if (file.size > 10485760) {
      toastAndNavigate(dispatch, true, "error", `${file.name} exceeds the 10MB limit`);
      return false;
    }

    return true;
  };

  const uploadFileToS3 = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("document", file);
    formData.append("folder", `document/${file.name}`);

    const uploadResponse = await axiosInstance.post(
      `${process.env.NEXT_PUBLIC_WEB_URL}/upload-to-s3`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );

    const url = uploadResponse?.data?.data;
    if (!url) {
      throw new Error("Upload URL was not returned by server");
    }
    return url;
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      if (!validatePickedFile(file)) return;

      setSelectedFile(file);

      // Suggest a clean initial name from filename without extension if empty
      if (!uploadDocName.trim()) {
        const cleanBase = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
        setUploadDocName(cleanBase);
      }

      if (file.type && file.type.startsWith("image/")) {
        setSelectedFilePreview(URL.createObjectURL(file));
      } else {
        setSelectedFilePreview("");
      }
    }
  };

  const handleCancelSelectedFile = () => {
    setSelectedFile(null);
    setSelectedFilePreview("");
    setUploadDocName("");
    const fileInput = document.getElementById("add-document-input") as HTMLInputElement | null;
    if (fileInput) {
      fileInput.value = "";
    }
  };

  // Upload document function (explicitly triggered by user)
  const handleUploadSelectedFile = async () => {
    if (!selectedFile) return;
    if (onRequireExpectedDate && !onRequireExpectedDate()) return;

    const cleanName = uploadDocName.trim();
    if (!cleanName) {
      toastAndNavigate(dispatch, true, "error", "Please enter a document name before uploading");
      return;
    }

    setIsUploading(true);

    try {
      const attachmentUrl = await uploadFileToS3(selectedFile);

      await axiosInstance.post(`${process.env.NEXT_PUBLIC_WEB_URL}/create-document`, {
        document_url: attachmentUrl,
        customer_id: customerId,
        ...(applicationId ? { customer_application_id: Number(applicationId) } : {}),
        document_name: cleanName,
        type: cleanName.toLowerCase(),
      });

      if (onCreateHistory && ticketId) {
        try {
          await onCreateHistory({
            ticket_id: ticketId,
            action: `${decodedToken()?.username} uploaded document "${cleanName}" (${selectedFile.name})`,
          });
        } catch (histErr) {
          console.error("Error creating ticket history for document upload:", histErr);
        }
      }

      toastAndNavigate(dispatch, true, "info", "Document uploaded successfully");

      if (onDocumentUploaded) {
        await onDocumentUploaded();
      }

      handleCancelSelectedFile();
    } catch (err) {
      console.error("Error uploading document:", err);
      toastAndNavigate(dispatch, true, "error", "Error uploading document");
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenEditDialog = (doc: any) => {
    if (onRequireExpectedDate && !onRequireExpectedDate()) return;
    const currentDisplay =
      doc?.document_name?.trim() ||
      capitalizeFirstLetter(doc?.type) ||
      "";
    setEditingDoc(doc);
    setEditDocName(currentDisplay);
    setEditFile(null);
    setEditFilePreview("");
  };

  const handleCloseEditDialog = () => {
    if (isSavingEdit) return;
    setEditingDoc(null);
    setEditDocName("");
    setEditFile(null);
    setEditFilePreview("");
    const fileInput = document.getElementById("edit-document-file-input") as HTMLInputElement | null;
    if (fileInput) {
      fileInput.value = "";
    }
  };

  const handleEditFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      if (!validatePickedFile(file)) return;
      setEditFile(file);
      if (file.type && file.type.startsWith("image/")) {
        setEditFilePreview(URL.createObjectURL(file));
      } else {
        setEditFilePreview("");
      }
    }
  };

  const handleSaveDocumentEdit = async () => {
    if (!editingDoc?.id) return;
    const cleanName = editDocName.trim();
    if (!cleanName) {
      toastAndNavigate(dispatch, true, "error", "Document name cannot be empty");
      return;
    }

    const previousName = getDocumentDisplayName(editingDoc);
    const nameChanged = cleanName !== previousName;
    if (!nameChanged && !editFile) {
      handleCloseEditDialog();
      return;
    }

    setIsSavingEdit(true);
    try {
      let replacementUrl: string | undefined;
      if (editFile) {
        replacementUrl = await uploadFileToS3(editFile);
      }

      await axiosInstance.patch(
        `${process.env.NEXT_PUBLIC_WEB_URL}/update-document/${editingDoc.id}`,
        {
          document_name: cleanName,
          type: cleanName.toLowerCase(),
          ...(replacementUrl ? { document_url: replacementUrl } : {}),
        }
      );

      if (onCreateHistory && ticketId) {
        try {
          const details: string[] = [];
          if (nameChanged) {
            details.push(`renamed "${previousName}" to "${cleanName}"`);
          }
          if (editFile) {
            details.push(`replaced file with ${editFile.name}`);
          }
          await onCreateHistory({
            ticket_id: ticketId,
            action: `${decodedToken()?.username} updated document (${details.join(" & ")})`,
          });
        } catch (histErr) {
          console.error("Error creating ticket history for document update:", histErr);
        }
      }

      toastAndNavigate(dispatch, true, "info", "Document updated successfully");
      if (onDocumentUploaded) {
        await onDocumentUploaded();
      }
      setEditingDoc(null);
      setEditDocName("");
      setEditFile(null);
      setEditFilePreview("");
    } catch (err) {
      console.error("Error updating document:", err);
      toastAndNavigate(dispatch, true, "error", "Failed to update document");
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Handler for button click to trigger file input
  const handleAddDocumentClick = () => {
    if (onRequireExpectedDate && !onRequireExpectedDate()) return;
    const fileInput = document.getElementById("add-document-input");
    if (fileInput) {
      fileInput.click();
    }
  };

  const isPDF = (url?: string) => Boolean(url && url.toLowerCase().endsWith(".pdf"));

  return (
    <Box sx={{ height: "100%", width: "100%" }}>
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2, sm: 3 },
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: "space-between",
            alignItems: { xs: 'flex-start', sm: 'center' },
            mb: 2,
            borderBottom: "1px solid rgba(0,0,0,0.06)",
            pb: 1.5,
            gap: 1.5,
          }}
        >
          <Typography
            variant="h6"
            sx={{
              color: "#1e293b",
              fontWeight: 700,
              fontSize: { xs: "1.1rem", sm: "1.2rem", md: "1.25rem" },
            }}
          >
            Documents
          </Typography>

          <Tooltip title="Select a new document to upload">
            <span>
              <Button
                variant="contained"
                size="small"
                startIcon={<CloudUploadIcon sx={{ fontSize: "16px !important" }} />}
                onClick={handleAddDocumentClick}
                disabled={isUploading}
                sx={{
                  bgcolor: "#3949ab",
                  color: "#ffffff",
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  borderRadius: "6px",
                  px: 1.8,
                  py: 0.45,
                  boxShadow: "none",
                  minWidth: "fit-content",
                  "&:hover": { bgcolor: "#303f9f", boxShadow: "none" },
                  "&:disabled": { bgcolor: "#cbd5e1", color: "#94a3b8" },
                }}
              >
                Add Document
              </Button>
            </span>
          </Tooltip>
          <input
            id="add-document-input"
            type="file"
            accept="image/*,.pdf,.doc,.docx,.txt"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </Box>

        {/* Selected Document Pending Upload Section */}
        {selectedFile && (
          <Box
            sx={{
              mb: 2,
              p: 1.5,
              bgcolor: "#f8fafc",
              border: "1px dashed #cbd5e1",
              borderRadius: "8px",
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                color: "#475569",
                textTransform: "uppercase",
                fontSize: "0.7rem",
                mb: 0.8,
                display: "block",
                letterSpacing: "0.02em",
              }}
            >
              Selected Document
            </Typography>
            <Box sx={{ mb: 1.5 }}>
              <Autocomplete
                freeSolo
                size="small"
                options={COMMON_DOCUMENT_NAMES}
                inputValue={uploadDocName}
                onInputChange={(_, value) => setUploadDocName(value)}
                onChange={(_, value) => {
                  if (typeof value === "string") setUploadDocName(value);
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Document Name *"
                    placeholder="Enter name (e.g. Salary Slip, Rent Agreement, PAN Card)"
                    size="small"
                    fullWidth
                    sx={{
                      bgcolor: "#ffffff",
                      "& .MuiOutlinedInput-root": {
                        borderRadius: "6px",
                        fontSize: "0.85rem",
                      },
                    }}
                  />
                )}
              />
            </Box>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                p: 1.2,
                bgcolor: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                gap: 1.5,
              }}
            >
              {selectedFilePreview ? (
                <Box
                  component="img"
                  src={selectedFilePreview}
                  alt="Preview"
                  sx={{
                    width: 38,
                    height: 38,
                    objectFit: "cover",
                    borderRadius: "4px",
                    border: "1px solid #e2e8f0",
                    flexShrink: 0,
                  }}
                />
              ) : (
                <InsertDriveFileIcon sx={{ color: "#3949ab", fontSize: 28, flexShrink: 0 }} />
              )}

              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                  variant="body2"
                  sx={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    color: "#0f172a",
                  }}
                >
                  {selectedFile.name}
                </Typography>
                <Typography variant="caption" sx={{ color: "#64748b", fontSize: "0.72rem" }}>
                  {formatFileSize(selectedFile.size)}
                </Typography>
              </Box>

              {/* Action Buttons: Delete/Remove & Upload */}
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
                <Tooltip title="Remove selected file">
                  <IconButton
                    size="small"
                    onClick={handleCancelSelectedFile}
                    disabled={isUploading}
                    sx={{
                      color: "#ef4444",
                      p: 0.5,
                      borderRadius: "6px",
                      "&:hover": {
                        bgcolor: "rgba(239, 68, 68, 0.08)",
                        color: "#dc2626",
                      },
                    }}
                  >
                    <DeleteIcon sx={{ fontSize: "18px" }} />
                  </IconButton>
                </Tooltip>

                <Button
                  size="small"
                  variant="contained"
                  onClick={handleUploadSelectedFile}
                  disabled={isUploading}
                  startIcon={
                    isUploading ? (
                      <CircularProgress size={14} color="inherit" />
                    ) : (
                      <CloudUploadIcon sx={{ fontSize: "16px !important" }} />
                    )
                  }
                  sx={{
                    bgcolor: "#3949ab",
                    color: "#ffffff",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    textTransform: "none",
                    borderRadius: "6px",
                    px: 1.8,
                    py: 0.45,
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#303f9f", boxShadow: "none" },
                    "&:disabled": { bgcolor: "#cbd5e1", color: "#94a3b8" },
                  }}
                >
                  {isUploading ? "Uploading..." : "Upload"}
                </Button>
              </Box>
            </Box>
          </Box>
        )}

        {documents.length > 0 ? (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              width: "100%",
              gap: 1,
            }}
          >
            {displayedDocuments.map((doc: any, index: number) => {
              const docKey = String(doc?.id ?? `${startIndex + index}`);
              const displayName = getDocumentDisplayName(doc);
              return (
              <React.Fragment key={docKey}>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "0.9rem 1rem",
                    background: "var(--mui-palette-neutral-100)",
                    border: "1px solid var(--mui-palette-neutral-200)",
                    borderRadius: "8px",
                    width: "100%",
                    gap: 1.5,
                    transition: "all 0.2s ease",
                    "&:hover": {
                      background: "#fff",
                      borderColor: "#3949ab",
                      boxShadow: "0px 2px 8px rgba(0,0,0,0.05)",
                    },
                  }}
                >
                  <Typography
                    variant="body1"
                    sx={{ color: "#172B4D", fontWeight: 500, flexGrow: 1, fontSize: "0.9rem" }}
                  >
                    {displayName}
                  </Typography>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexShrink: 0 }}>
                    {!!doc?.id && (
                      <Tooltip title="Rename or replace this document">
                        <IconButton
                          aria-label="Edit document"
                          onClick={() => handleOpenEditDialog(doc)}
                          size="small"
                          sx={{
                            color: "#475569",
                            border: "1px solid #cbd5e1",
                            borderRadius: "6px",
                            width: 30,
                            height: 30,
                            "&:hover": {
                              bgcolor: "#f1f5f9",
                              borderColor: "#94a3b8",
                              color: "#0f172a",
                            },
                          }}
                        >
                          <EditOutlinedIcon sx={{ fontSize: "16px" }} />
                        </IconButton>
                      </Tooltip>
                    )}
                    {canDeleteDocument && !!doc?.id && (
                      <Tooltip title="Delete this document">
                        <IconButton
                          aria-label="Delete document"
                          onClick={() => {
                            if (onRequireExpectedDate && !onRequireExpectedDate()) return;
                            setDeletingDoc(doc);
                          }}
                          size="small"
                          sx={{
                            color: "#dc2626",
                            border: "1px solid rgba(220, 38, 38, 0.35)",
                            borderRadius: "6px",
                            width: 30,
                            height: 30,
                            "&:hover": {
                              bgcolor: "rgba(220, 38, 38, 0.08)",
                              borderColor: "#dc2626",
                            },
                          }}
                        >
                          <DeleteIcon sx={{ fontSize: "16px" }} />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title={isPDF(doc.document_url) ? "Open PDF in new tab" : "View Document Image"}>
                      <span>
                        <Button
                          onClick={() => {
                            if (!isPDF(doc.document_url)) {
                              toggleAttachment(docKey);
                            }
                          }}
                          variant="outlined"
                          size="small"
                          sx={{
                            color: "#3949ab",
                            borderColor: "#cbd5e1",
                            fontSize: "0.78rem",
                            fontWeight: 600,
                            textTransform: "none",
                            borderRadius: "6px",
                            px: 1.5,
                            py: 0.3,
                            "&:hover": {
                              bgcolor: "rgba(57, 73, 171, 0.08)",
                              borderColor: "#3949ab",
                            },
                          }}
                        >
                          {isPDF(doc.document_url) ? (
                            <a
                              href={doc.document_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: "inherit", textDecoration: "none" }}
                            >
                              Open PDF
                            </a>
                          ) : (
                            "View"
                          )}
                        </Button>
                      </span>
                    </Tooltip>
                  </Box>
                </Box>

                {/* Conditional rendering of the attachment */}
                {showAttachment[docKey] && (
                  <Box
                    sx={{
                      position: "fixed",
                      top: "50%",
                      left: "50%",
                      transform: "translate(-50%, -50%)",
                      zIndex: 1000,
                      backgroundColor: "white",
                      borderRadius: "8px",
                      boxShadow: "0px 4px 12px rgba(0, 0, 0, 0.15)",
                      padding: 2,
                      textAlign: "center",
                      maxHeight: "85vh",
                      maxWidth: "90vw",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                    }}
                  >
                    <Box sx={{ mb: 2, overflow: "auto", maxHeight: "70vh" }}>
                      <img
                        src={doc.document_url}
                        alt={`Attachment for ${displayName}`}
                        style={{
                          maxHeight: "65vh",
                          maxWidth: "80vw",
                          objectFit: "contain",
                          borderRadius: "6px",
                        }}
                      />
                    </Box>
                    <Button
                      onClick={() => toggleAttachment(docKey)}
                      variant="outlined"
                      size="small"
                      sx={{
                        textTransform: "none",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        color: "#64748b",
                        borderColor: "#cbd5e1",
                        borderRadius: "6px",
                        px: 2,
                        py: 0.4,
                        "&:hover": {
                          bgcolor: "#f1f5f9",
                          borderColor: "#94a3b8",
                          color: "#0f172a",
                        },
                      }}
                    >
                      Close
                    </Button>
                  </Box>
                )}
              </React.Fragment>
              );
            })}
          </Box>
        ) : (
          <Typography
            sx={{
              color: "#5E6C84",
              fontSize: "0.85rem",
              py: 2,
            }}
          >
            No documents available.
          </Typography>
        )}
        {documents.length > itemsPerPage && (
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: 3,
              pt: 2,
              borderTop: "1px solid rgba(0,0,0,0.08)",
              width: "100%",
            }}
          >
            <Button
              variant="outlined"
              size="small"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((prev) => prev - 1)}
              sx={{
                color: "#64748b",
                borderColor: "#cbd5e1",
                fontSize: "0.78rem",
                fontWeight: 600,
                textTransform: "none",
                borderRadius: "6px",
                px: 1.5,
                py: 0.3,
                "&:hover": {
                  bgcolor: "#f1f5f9",
                  borderColor: "#94a3b8",
                  color: "#0f172a",
                },
                "&:disabled": { borderColor: "#e2e8f0", color: "#94a3b8" },
              }}
            >
              Previous
            </Button>
            <Typography
              variant="body2"
              sx={{
                color: "text.secondary",
                fontWeight: 600,
                fontSize: "0.8rem",
              }}
            >
              Page {currentPage} of {totalPages}
            </Typography>
            <Button
              variant="outlined"
              size="small"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((prev) => prev + 1)}
              sx={{
                color: "#64748b",
                borderColor: "#cbd5e1",
                fontSize: "0.78rem",
                fontWeight: 600,
                textTransform: "none",
                borderRadius: "6px",
                px: 1.5,
                py: 0.3,
                "&:hover": {
                  bgcolor: "#f1f5f9",
                  borderColor: "#94a3b8",
                  color: "#0f172a",
                },
                "&:disabled": { borderColor: "#e2e8f0", color: "#94a3b8" },
              }}
            >
              Next
            </Button>
          </Box>
        )}
      </Paper>
      <Dialog
        open={Boolean(editingDoc)}
        onClose={handleCloseEditDialog}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1.05rem" }}>
          Edit Document
        </DialogTitle>
        <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
          <Autocomplete
            freeSolo
            size="small"
            options={COMMON_DOCUMENT_NAMES}
            inputValue={editDocName}
            onInputChange={(_, value) => setEditDocName(value)}
            onChange={(_, value) => {
              if (typeof value === "string") setEditDocName(value);
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Document Name *"
                placeholder="Enter document name"
                size="small"
                fullWidth
              />
            )}
          />

          <Box>
            <Typography
              variant="caption"
              sx={{ color: "#475569", fontWeight: 600, display: "block", mb: 0.8 }}
            >
              Replace File (Optional)
            </Typography>
            <input
              id="edit-document-file-input"
              type="file"
              accept="image/*,.pdf,.doc,.docx,.txt"
              style={{ display: "none" }}
              onChange={handleEditFileChange}
            />
            <Button
              variant="outlined"
              size="small"
              startIcon={<CloudUploadIcon sx={{ fontSize: "16px !important" }} />}
              onClick={() => document.getElementById("edit-document-file-input")?.click()}
              disabled={isSavingEdit}
              sx={{ textTransform: "none", fontWeight: 600, borderRadius: "6px" }}
            >
              {editFile ? "Choose Different File" : "Change / Upload New File"}
            </Button>

            {editFile && (
              <Box
                sx={{
                  mt: 1.5,
                  p: 1.2,
                  bgcolor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: "6px",
                  display: "flex",
                  alignItems: "center",
                  gap: 1.2,
                }}
              >
                {editFilePreview ? (
                  <Box
                    component="img"
                    src={editFilePreview}
                    alt="Replacement preview"
                    sx={{ width: 36, height: 36, objectFit: "cover", borderRadius: "4px" }}
                  />
                ) : (
                  <InsertDriveFileIcon sx={{ color: "#3949ab", fontSize: 24 }} />
                )}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: "0.8rem" }}>
                    {editFile.name}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "#64748b" }}>
                    {formatFileSize(editFile.size)}
                  </Typography>
                </Box>
                <IconButton
                  size="small"
                  onClick={() => {
                    setEditFile(null);
                    setEditFilePreview("");
                  }}
                  disabled={isSavingEdit}
                  sx={{ color: "#ef4444" }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button
            onClick={handleCloseEditDialog}
            disabled={isSavingEdit}
            sx={{ textTransform: "none", color: "#64748b" }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveDocumentEdit}
            disabled={isSavingEdit || !editDocName.trim()}
            startIcon={isSavingEdit ? <CircularProgress size={14} color="inherit" /> : undefined}
            sx={{
              bgcolor: "#3949ab",
              textTransform: "none",
              fontWeight: 600,
              "&:hover": { bgcolor: "#303f9f" },
            }}
          >
            {isSavingEdit ? "Saving..." : "Save Changes"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(deletingDoc)}
        onClose={() => {
          if (!isDeletingDoc) setDeletingDoc(null);
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1.05rem", color: "#dc2626" }}>
          Delete Document
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ color: "#334155" }}>
            Are you sure you want to delete{" "}
            <strong>{deletingDoc ? getDocumentDisplayName(deletingDoc) : "this document"}</strong>?
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button
            onClick={() => setDeletingDoc(null)}
            disabled={isDeletingDoc}
            sx={{ textTransform: "none", color: "#64748b" }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={isDeletingDoc}
            startIcon={isDeletingDoc ? <CircularProgress size={14} color="inherit" /> : undefined}
            onClick={async () => {
              if (!deletingDoc?.id) return;
              const docName = getDocumentDisplayName(deletingDoc);
              setIsDeletingDoc(true);
              try {
                const delRes = await axiosInstance.delete(`/delete-document/${deletingDoc.id}`);
                if (delRes?.status >= 400 || (delRes?.data?.statusCode && delRes.data.statusCode >= 400)) {
                  throw new Error(delRes?.data?.message || "Failed to delete document");
                }
                if (onCreateHistory && ticketId) {
                  try {
                    await onCreateHistory({
                      ticket_id: ticketId,
                      action: `${decodedToken()?.username} deleted document "${docName}"`,
                    });
                  } catch (histErr) {
                    console.error("Error creating ticket history for document delete:", histErr);
                  }
                }
                toastAndNavigate(dispatch, true, "info", "Document deleted successfully");
                if (onDocumentUploaded) {
                  await onDocumentUploaded();
                }
                setDeletingDoc(null);
              } catch (err: any) {
                console.error("Error deleting document:", err);
                const errMsg =
                  err?.response?.data?.message ||
                  err?.message ||
                  "Failed to delete document";
                toastAndNavigate(dispatch, true, "error", errMsg);
              } finally {
                setIsDeletingDoc(false);
              }
            }}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {isDeletingDoc ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>

      <Toast
        alerting={toast.toastAlert}
        severity={toast.toastSeverity}
        message={toast.toastMessage}
      />
    </Box>
  );
};

export default memo(TicketDocuments);
