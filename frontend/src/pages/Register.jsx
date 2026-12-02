import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import AuthShell from "../ui/AuthShell";
import { useFeedback } from "../ui/Feedback";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { toast } = useFeedback();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.post("/register", { name, email, password });
      toast.ok("Account created. Sign in to continue.");
      navigate("/login");
    } catch (err) {
      setError(err.response?.data?.message || "Could not create the account. Check that the server is running.");
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="auth-form" onSubmit={handleSubmit}>
        <h1 className="auth-title">Create account</h1>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <label className="field-group">
          <span className="label">Name</span>
          <input className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>

        <label className="field-group">
          <span className="label">Email</span>
          <input
            className="field"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field-group">
          <span className="label">Password</span>
          <input
            className="field"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
          <span className="hint">At least 6 characters</span>
        </label>

        <button className="btn btn-primary" disabled={busy} style={{ height: 42 }}>
          {busy ? "Creating..." : "Create account"}
        </button>

        <p className="hint" style={{ textAlign: "center" }}>
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
