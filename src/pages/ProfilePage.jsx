import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Camera, Save, Settings2, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/components/api";
import { authClient } from "@/lib/auth-client";
import { Button, ErrorMessage, Field, LoadingState, PageHeader, Surface } from "@/components/ui";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image could not be opened. Choose a different file."));
    };
    image.src = url;
  });
}

function compressImage(file) {
  return loadImage(file).then(async (image) => {
    for (const size of [320, 256, 192]) {
      const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare this image.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.68, 0.55]) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= 120_000) {
          return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("This image could not be prepared."));
            reader.readAsDataURL(blob);
          });
        }
      }
    }
    throw new Error("Choose a smaller image for your profile picture.");
  });
}

export function ProfilePage({ session }) {
  const [displayName, setDisplayName] = useState(session?.user?.name || "");
  const [avatar, setAvatar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const profile = await api("/api/profile");
      setDisplayName(profile.displayName);
      setAvatar(profile.avatar);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  async function chooseImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Choose an image smaller than 8 MB.");
      return;
    }
    try {
      setAvatar(await compressImage(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare your profile picture.");
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await api("/api/profile", {
        method: "PUT",
        body: JSON.stringify({ displayName, avatar }),
      });
      setDisplayName(saved.displayName);
      setAvatar(saved.avatar);
      window.dispatchEvent(new CustomEvent("clozeforge:profile-updated", { detail: saved }));
      try {
        await authClient.updateProfile({ displayName: saved.displayName });
      } catch (cause) {
        setError(`Your profile was saved, but your account name could not be updated: ${cause instanceof Error ? cause.message : "Please try again."}`);
        return;
      }
      setNotice("Your profile has been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading your profile" />;

  return (
    <>
      <PageHeader title="Your profile" description="Make your workspace feel like yours." />
      <ErrorMessage onRetry={loadProfile}>{error}</ErrorMessage>
      {notice && <div className="notice notice--success" role="status">{notice}</div>}
      <div className="profile-layout">
        <Surface>
          <div className="section-heading">
            <div>
              <h2>Personal details</h2>
              <p>Choose the name and picture shown in your workspace.</p>
            </div>
          </div>
          <form className="form-stack" onSubmit={saveProfile}>
            <div className="profile-picture-row">
              <button
                className="profile-avatar-upload"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Change profile picture"
                disabled={saving}
              >
                <span className="profile-avatar">
                  {avatar
                    ? <img src={avatar} alt="" />
                    : <span>{(displayName || session?.user?.email || "C")[0].toUpperCase()}</span>}
                </span>
                <span className="profile-avatar-edit"><Camera size={16} aria-hidden="true" /></span>
              </button>
              <div>
                <strong>Profile picture</strong>
                <p id="profile-picture-hint">JPG, PNG, or another image. It will be resized before saving.</p>
                <input
                  ref={fileInputRef}
                  className="profile-picture-input"
                  type="file"
                  accept="image/*"
                  aria-describedby="profile-picture-hint"
                  onChange={chooseImage}
                />
                {avatar && (
                  <button className="text-button" type="button" onClick={() => setAvatar(null)}>
                    Remove picture
                  </button>
                )}
              </div>
            </div>
            <Field
              label="Display name"
              name="displayName"
              autoComplete="name"
              maxLength={80}
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
            <div className="settings-save">
              <Button type="submit" loading={saving}><Save size={16} aria-hidden="true" /> Save profile</Button>
            </div>
          </form>
        </Surface>

        <Surface>
          <div className="section-heading">
            <div>
              <h2>Account and preferences</h2>
              <p>Manage your sign-in details and study workspace defaults.</p>
            </div>
          </div>
          <div className="profile-account-row">
            <span className="profile-account-icon"><UserRound size={18} aria-hidden="true" /></span>
            <div><strong>Sign-in email</strong><small>{session?.user?.email || "No email address available"}</small></div>
          </div>
          <Link className="profile-settings-link" to="/settings">
            <span className="profile-account-icon"><Settings2 size={18} aria-hidden="true" /></span>
            <span><strong>Study preferences</strong><small>AI defaults, accessibility, and exports</small></span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Surface>
      </div>
    </>
  );
}
