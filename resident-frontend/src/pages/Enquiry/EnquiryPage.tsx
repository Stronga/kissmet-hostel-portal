import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api/client";
import kissmetLogoAvif from "../../assets/kissmet-logo.avif";
import kissmetLogoWebp from "../../assets/kissmet-logo.webp";
import kissmetLogo from "../../assets/kissmet-logo.png";
import { Button } from "../../components/common/Button";
import { Card } from "../../components/common/Card";
import { FormField, SelectField } from "../../components/common/FormField";
import { ResponsiveImage } from "../../components/common/ResponsiveImage";
import { usePageTitle } from "../../hooks/usePageTitle";
import { safeAuthError } from "../../utils/errors";
import hostelIllustrationAvif from "../../assets/hostel-illustration.avif";
import hostelIllustrationWebp from "../../assets/hostel-illustration.webp";
import hostelIllustration from "../../assets/hostel-illustration.png";

export function EnquiryPage() {
  usePageTitle("Accommodation enquiry");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredTerm, setPreferredTerm] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (name.trim().length < 2) { setError("Enter your name."); return; }
    if (!email.trim() && !phone.trim()) { setError("Enter an email or a phone number."); return; }
    if (message.trim().length < 10) { setError("Tell us a little more about the accommodation you need."); return; }
    setSaving(true);
    try {
      const result = await apiRequest<{ ok: true; data: { received: boolean; reference: string | null } }>("/public/enquiries", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          preferredTerm: preferredTerm || null,
          message: message.trim(),
          website
        })
      });
      setReference(result.data.reference);
    } catch (err) {
      setError(safeAuthError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-8">
      <div className="pointer-events-none absolute bottom-0 left-0 z-0 h-[40vh] w-[85%] max-w-xl sm:h-[55vh] sm:w-[65%] sm:max-w-2xl" aria-hidden="true">
        <ResponsiveImage avif={hostelIllustrationAvif} webp={hostelIllustrationWebp} png={hostelIllustration} alt="" decorative width={1100} height={619} loading="eager" imgClassName="h-full w-full object-contain object-left-bottom opacity-90" />
      </div>
      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-4">
        <ResponsiveImage
          avif={kissmetLogoAvif}
          webp={kissmetLogoWebp}
          png={kissmetLogo}
          alt="Kissmet Hostel"
          width={316}
          height={240}
          loading="eager"
          fetchPriority="high"
          imgClassName="h-16 w-auto object-contain sm:h-20"
        />
        <Card className="w-full">
          <h1 className="text-2xl font-semibold text-text-primary">Accommodation enquiry</h1>
          <p className="mt-2 text-sm text-text-secondary">No account is needed. Reception will review this. We do not send a text or email from this form.</p>
          {reference ? (
            <p className="mt-4 text-sm text-text-primary" role="status">Received. Your reference is {reference}.</p>
          ) : (
            <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-3">
              <FormField label="Name" name="name" value={name} onChange={(event) => setName(event.target.value)} required autoComplete="name" />
              <FormField label="Email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" hint="Email or phone is enough." />
              <FormField label="Phone" name="phone" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" />
              <SelectField label="Preferred term" name="preferredTerm" value={preferredTerm} onChange={(event) => setPreferredTerm(event.target.value)} options={[{ value: "", label: "No preference" }, { value: "academic_calendar", label: "Academic calendar" }, { value: "calendar_year", label: "Calendar year" }, { value: "short_term", label: "Short-term" }]} />
              <label className="block text-sm font-semibold text-text-primary" htmlFor="enquiry-message">Message
                <textarea id="enquiry-message" value={message} onChange={(event) => setMessage(event.target.value)} required minLength={10} rows={4} className="mt-2 w-full rounded-token border border-border bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
              </label>
              <div className="absolute left-[-9999px] h-0 overflow-hidden" aria-hidden="true">
                <label htmlFor="enquiry-website">Website</label>
                <input id="enquiry-website" name="website" value={website} onChange={(event) => setWebsite(event.target.value)} tabIndex={-1} autoComplete="off" />
              </div>
              {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
              <Button type="submit" disabled={saving}>{saving ? "Sending" : "Send enquiry"}</Button>
            </form>
          )}
          <p className="mt-4 text-sm"><Link to="/login" className="font-semibold text-primary">Back to sign in</Link></p>
        </Card>
      </div>
    </main>
  );
}
