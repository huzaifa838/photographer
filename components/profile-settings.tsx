"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AuthGate } from "@/components/auth-gate";
import { useAuth } from "@/components/auth-provider";
import { getFirebaseDb } from "@/lib/firebase/client";
import { doc, getDoc } from "firebase/firestore";
import {
  cloudinarySignatureSchema,
  profileSchema,
  usernameSchema,
} from "@/lib/validation";
import { readApiJson } from "@/lib/api-client";

type ProfileInput = z.input<typeof profileSchema>;
type ProfileValues = z.output<typeof profileSchema>;

function AvatarPicker({
  publicId,
  onChange,
}: {
  publicId: string;
  onChange: (value: string) => void;
}) {
  const { user } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) {
      setError("Choose a JPG, PNG, or WebP image up to 4 MB.");
      event.target.value = "";
      return;
    }
    if (!user || !user.emailVerified) {
      setError("Verify your email address before changing your profile photograph.");
      return;
    }

    setBusy(true);
    try {
      const token = await user.getIdToken();
      const signatureResponse = await fetch("/api/cloudinary/signature", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "avatar" }),
      });
      const signed = cloudinarySignatureSchema.parse(await readApiJson(signatureResponse));

      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", signed.apiKey);
      formData.append("signature", signed.signature);
      for (const [key, value] of Object.entries(signed.params)) formData.append(key, String(value));

      const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload`, {
        method: "POST",
        body: formData,
      });
      const result = await readApiJson(response);
      if (
        result.resource_type !== "image" ||
        typeof result.public_id !== "string" ||
        !result.public_id.startsWith(`${signed.folder}/`)
      ) {
        throw new Error("The profile photograph could not be uploaded.");
      }
      onChange(result.public_id);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The profile photograph could not be uploaded.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  return (
    <div className="avatar-picker">
      <div className="avatar-picker-preview">
        <Camera size={19} />
        {publicId && <span className="avatar-saved">Photo selected</span>}
      </div>
      <div>
        <button className="button button-outline button-small" disabled={busy} onClick={() => fileInput.current?.click()} type="button">
          {busy ? "Uploading…" : publicId ? "Change photograph" : "Choose photograph"}
        </button>
        <input ref={fileInput} accept="image/jpeg,image/png,image/webp" aria-label="Upload profile photograph" className="visually-hidden" onChange={upload} type="file" />
        <p className="field-hint">JPG, PNG, or WebP · up to 4 MB.</p>
        {error && <span className="field-error" role="alert">{error}</span>}
      </div>
    </div>
  );
}

function SettingsForm() {
  const router = useRouter();
  const { user } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const form = useForm<ProfileInput, undefined, ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      username: "",
      displayName: "",
      bio: "",
      location: "",
      profilePhotoPublicId: "",
    },
  });
  const username = useWatch({ control: form.control, name: "username" });
  const profilePhotoPublicId = useWatch({
    control: form.control,
    name: "profilePhotoPublicId",
  }) ?? "";

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!user) return;
      try {
        const snapshot = await getDoc(doc(getFirebaseDb(), "users", user.uid));
        if (active && snapshot.exists()) {
          const storedDisplayName = snapshot.get("displayName");
          form.reset({
            username: snapshot.get("username") ?? "",
            displayName:
              typeof storedDisplayName === "string" && storedDisplayName.trim()
                ? storedDisplayName
                : user.displayName ?? "",
            bio: snapshot.get("bio") ?? "",
            location: snapshot.get("location") ?? "",
            profilePhotoPublicId: snapshot.get("profilePhotoPublicId") ?? "",
          });
        } else if (active) {
          form.reset({
            username: "",
            displayName: user.displayName ?? "",
            bio: "",
            location: "",
            profilePhotoPublicId: "",
          });
        }
      } catch (error) {
        if (active) {
          setIsError(true);
          setMessage(error instanceof Error ? error.message : "Could not load your profile.");
        }
      } finally {
        if (active) setLoaded(true);
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [form, user]);

  async function save(values: ProfileValues) {
    if (!user) return;
    setMessage("");
    setIsError(false);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      await readApiJson(response);
      setMessage("Your profile has been saved.");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Profile could not be saved.");
    }
  }

  if (!loaded) return <div aria-label="Loading profile" className="skeleton-card" />;

  return (
    <form className="form-wrap settings-form" onSubmit={form.handleSubmit(save)}>
      {message && <p className={isError ? "form-error" : "form-success"} role={isError ? "alert" : "status"}>{message}</p>}
      <div className="field">
        <label htmlFor="settingsUsername">Username</label>
        <input
          id="settingsUsername"
          autoComplete="username"
          readOnly={usernameSchema.safeParse(username).success}
          {...form.register("username")}
        />
        <span className="field-hint">Your profile URL is /photographers/{username || "username"}.</span>
      </div>
      <div className="field">
        <label htmlFor="settingsDisplayName">Display name</label>
        <input id="settingsDisplayName" maxLength={60} {...form.register("displayName")} />
        {form.formState.errors.displayName && <span className="field-error">{form.formState.errors.displayName.message}</span>}
      </div>
      <div className="field">
        <label htmlFor="settingsBio">Bio</label>
        <textarea id="settingsBio" maxLength={280} {...form.register("bio")} />
        <span className="field-hint">Up to 280 characters.</span>
      </div>
      <div className="field">
        <label htmlFor="settingsLocation">Location (optional)</label>
        <input id="settingsLocation" maxLength={100} {...form.register("location")} />
      </div>
      <div className="field">
        <label>Profile photograph</label>
        <AvatarPicker
          onChange={(value) => form.setValue("profilePhotoPublicId", value, { shouldDirty: true })}
          publicId={profilePhotoPublicId}
        />
      </div>
      <div className="field">
        <label>Email</label>
        <input aria-readonly="true" readOnly value={user?.email ?? ""} />
        <span className="field-hint">{user?.emailVerified ? "Email verified" : "Verify your email address before uploading photographs."}</span>
      </div>
      <button className="button" disabled={form.formState.isSubmitting} type="submit">{form.formState.isSubmitting ? "Saving…" : "Save profile"}</button>
    </form>
  );
}

export function ProfileSettings() {
  return (
    <AuthGate>
      <section className="page-shell">
        <header className="page-heading">
          <div><span className="eyebrow">Your account</span><h1>Profile settings</h1><p>Tell the community a little about the photographer behind the camera.</p></div>
        </header>
        <SettingsForm />
      </section>
    </AuthGate>
  );
}
