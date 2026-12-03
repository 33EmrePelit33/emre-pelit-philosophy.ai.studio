import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import type { LanguageCode } from '../types';

const OWNER_EMAIL = 'emrepelit39@gmail.com';

interface ApprovedCommentItem {
  commentUid: string;
  articleId: string;
  authorName: string;
  authorAffiliation: string;
  commentText: string;
  moderatedAt: string | null;
  createdAt: string;
}

interface PendingModerationComment extends ApprovedCommentItem {
  articleTitle: string;
  authorEmail: string;
  status: string;
  emailDelivered: boolean;
  emailProvider: string;
}

interface ArticleCommentsSectionProps {
  articleId: string;
  articleTitle: string;
  language: LanguageCode;
  compact?: boolean;
}

export const ArticleCommentsSection: React.FC<ArticleCommentsSectionProps> = ({
  articleId,
  articleTitle,
  language,
  compact = false,
}) => {
  const isEn = language === 'en';
  const [comments, setComments] = useState<ApprovedCommentItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form states
  const [authorName, setAuthorName] = useState<string>('');
  const [authorAffiliation, setAuthorAffiliation] = useState<string>('');
  const [authorEmail, setAuthorEmail] = useState<string>('');
  const [commentText, setCommentText] = useState<string>('');
  const [kvkkConsent, setKvkkConsent] = useState<boolean>(false);
  const [honeypot, setHoneypot] = useState<string>('');
  const [mathChallenge, setMathChallenge] = useState<{ a: number; b: number }>(() => ({
    a: Math.floor(Math.random() * 6) + 2,
    b: Math.floor(Math.random() * 7) + 1,
  }));
  const [mathInput, setMathInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Owner moderation (active strictly when signed in via Firebase Auth as emrepelit39@gmail.com)
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingModerationComment[]>([]);
  const [loadingQueue, setLoadingQueue] = useState<boolean>(false);
  const [moderatingUid, setModeratingUid] = useState<string | null>(null);
  const [showAllPending, setShowAllPending] = useState<boolean>(false);

  const isOwner = Boolean(
    currentUser?.email && currentUser.email.trim().toLowerCase() === OWNER_EMAIL
  );

  const loadApprovedComments = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(articleId)}`);
      if (!res.ok) throw new Error('Yorumlar yüklenemedi.');
      const data = await res.json();
      setComments(Array.isArray(data?.comments) ? data.comments : []);
    } catch {
      setLoadError(
        isEn
          ? 'Could not load approved comments right now.'
          : 'Onaylı yorumlar şu anda yüklenemedi.'
      );
    } finally {
      setLoading(false);
    }
  }, [articleId, isEn]);

  const loadOwnerPendingQueue = useCallback(
    async (user: User | null) => {
      if (!user?.email || user.email.trim().toLowerCase() !== OWNER_EMAIL) {
        setPendingQueue([]);
        return;
      }
      setLoadingQueue(true);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/comments/moderation/list?status=pending', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setPendingQueue(Array.isArray(data?.comments) ? data.comments : []);
        }
      } catch {
        // Non-blocking
      } finally {
        setLoadingQueue(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadApprovedComments();
  }, [loadApprovedComments]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user?.email?.trim().toLowerCase() === OWNER_EMAIL) {
        void loadOwnerPendingQueue(user);
      } else {
        setPendingQueue([]);
      }
    });
    return () => unsub();
  }, [loadOwnerPendingQueue]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (honeypot.trim().length > 0) {
      setCommentText('');
      return;
    }

    if (authorName.trim().length < 2) {
      setSubmitError(
        isEn
          ? 'Please enter your name or pseudonym (at least 2 characters).'
          : 'Lütfen adınızı veya takma adınızı giriniz (en az 2 karakter).'
      );
      return;
    }

    if (commentText.trim().length < 5) {
      setSubmitError(
        isEn
          ? 'Please write a comment of at least 5 characters.'
          : 'Lütfen en az 5 karakterlik bir yorum yazınız.'
      );
      return;
    }

    if (Number(mathInput.trim()) !== mathChallenge.a + mathChallenge.b) {
      setSubmitError(
        isEn
          ? `Please solve the verification sum (${mathChallenge.a} + ${mathChallenge.b}).`
          : `Bot koruması için lütfen toplama işlemini doğru yanıtlayın (${mathChallenge.a} + ${mathChallenge.b}).`
      );
      return;
    }

    if (!kvkkConsent) {
      setSubmitError(
        isEn
          ? 'Explicit KVKK/GDPR consent is required before submitting your comment.'
          : 'KVKK (6698) ve GDPR açık rıza kutusunu işaretlemeden yorum gönderilemez.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId,
          articleTitle,
          authorName: authorName.trim(),
          authorAffiliation: authorAffiliation.trim(),
          authorEmail: authorEmail.trim(),
          commentText: commentText.trim(),
          kvkkConsentAccepted: true,
          _hp: honeypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(
          data?.error ||
            (isEn ? 'Could not submit comment.' : 'Yorum gönderilemedi.')
        );
        return;
      }

      setSubmitSuccess(
        isEn
          ? `Comment submitted (${data.commentUid}) and forwarded to emrepelit39@gmail.com for review. It will appear publicly once approved.`
          : `Yorumunuz alındı (${data.commentUid}) ve onay için emrepelit39@gmail.com adresine iletildi. Yazar onayının ardından bu makalenin altında yayınlanacaktır.`
      );
      setAuthorName('');
      setAuthorAffiliation('');
      setAuthorEmail('');
      setCommentText('');
      setKvkkConsent(false);
      setMathChallenge({
        a: Math.floor(Math.random() * 6) + 2,
        b: Math.floor(Math.random() * 7) + 1,
      });
      setMathInput('');
      if (isOwner && currentUser) {
        void loadOwnerPendingQueue(currentUser);
      }
    } catch {
      setSubmitError(
        isEn
          ? 'Network error while submitting comment. Please try again.'
          : 'Yorum gönderilirken bağlantı hatası oluştu. Lütfen tekrar deneyin.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleModerate = async (commentUid: string, action: 'approve' | 'reject') => {
    if (!currentUser || !isOwner) return;
    setModeratingUid(commentUid);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch(`/api/comments/moderation/${encodeURIComponent(commentUid)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setPendingQueue((prev) => prev.filter((item) => item.commentUid !== commentUid));
        if (action === 'approve') {
          void loadApprovedComments();
        }
      }
    } finally {
      setModeratingUid(null);
    }
  };

  const filteredPending = showAllPending
    ? pendingQueue
    : pendingQueue.filter((c) => c.articleId === articleId);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(isEn ? 'en-US' : 'tr-TR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <section
      id={`comments-${articleId}`}
      aria-label={isEn ? 'Reader Comments and Peer Discussion' : 'Okur Yorumları ve Değerlendirmeler'}
      className={`rounded-lg border border-stone-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/90 ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-5 scroll-mt-24`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
            <MessageSquare className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-sky-400" />
            <span>{isEn ? 'Moderated Academic Discussion' : 'Onaylı Okur Yorumları'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {comments.length} {isEn ? 'approved' : 'onaylı yorum'}
            </span>
            <span aria-hidden="true">·</span>
            <span>KVKK &amp; GDPR</span>
          </div>
          <h4 className="mt-1 text-base font-semibold text-stone-900 dark:text-slate-100">
            {isEn
              ? 'Leave a Comment on This Article'
              : 'Bu Makale Hakkında Yorum Bırakın'}
          </h4>
        </div>

        <button
          type="button"
          onClick={() => void loadApprovedComments()}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-stone-600 dark:text-slate-300 hover:text-[#1E3A8A] dark:hover:text-sky-400 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isEn ? 'Refresh' : 'Yenile'}</span>
        </button>
      </div>

      {/* Approved Comments List */}
      <div className="space-y-3">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400 py-3">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isEn ? 'Loading approved comments…' : 'Onaylı yorumlar yükleniyor…'}</span>
          </div>
        ) : loadError ? (
          <p className="text-xs text-rose-700 dark:text-rose-400">{loadError}</p>
        ) : comments.length === 0 ? (
          <p className="text-xs text-stone-600 dark:text-slate-400 py-2">
            {isEn
              ? 'No approved comments yet for this article. Be the first to contribute a thoughtful comment.'
              : 'Bu makale için henüz onaylanmış bir yorum bulunmuyor. İlk değerlendirmeyi aşağıdan gönderebilirsiniz.'}
          </p>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-slate-800">
            {comments.map((cmt) => (
              <div key={cmt.commentUid} className="py-3.5 first:pt-1 last:pb-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-stone-900 dark:text-slate-100">
                      {cmt.authorName}
                    </span>
                    {cmt.authorAffiliation && (
                      <>
                        <span aria-hidden="true" className="text-stone-400">
                          ·
                        </span>
                        <span className="text-stone-600 dark:text-slate-400">
                          {cmt.authorAffiliation}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400 tabular-nums">
                    {formatDate(cmt.createdAt)}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-stone-800 dark:text-slate-200 whitespace-pre-wrap">
                  {cmt.commentText}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Owner Moderation Queue (Strictly visible when signed in as emrepelit39@gmail.com) */}
      {isOwner && (
        <div className="rounded-lg border border-amber-400/70 dark:border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/60 dark:border-amber-700/50 pb-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200">
              <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
              <span>
                Yazar Moderasyon Kuyruğu ({OWNER_EMAIL}) · {pendingQueue.length} Bekleyen
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setShowAllPending((prev) => !prev)}
                className="text-amber-900 dark:text-amber-300 hover:underline font-medium cursor-pointer whitespace-nowrap"
              >
                {showAllPending
                  ? 'Yalnızca Bu Makale'
                  : `Tüm Makaleler (${pendingQueue.length})`}
              </button>
              <button
                type="button"
                onClick={() => void loadOwnerPendingQueue(currentUser)}
                className="text-amber-900 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
              >
                {loadingQueue ? 'Yükleniyor…' : 'Kuyruğu Yenile'}
              </button>
            </div>
          </div>

          {filteredPending.length === 0 ? (
            <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
              {showAllPending
                ? 'Onay bekleyen yorum bulunmuyor.'
                : 'Bu makale için onay bekleyen yorum bulunmuyor.'}
            </p>
          ) : (
            <div className="divide-y divide-amber-200/80 dark:divide-amber-800/50">
              {filteredPending.map((item) => (
                <div key={item.commentUid} className="py-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-stone-900 dark:text-slate-100">
                        {item.authorName}
                      </span>
                      {item.authorAffiliation && (
                        <span className="text-stone-600 dark:text-slate-400">
                          {' '}
                          · {item.authorAffiliation}
                        </span>
                      )}
                      {item.authorEmail && (
                        <span className="text-stone-500 dark:text-slate-400 font-mono">
                          {' '}
                          · {item.authorEmail}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400">
                      {item.commentUid} · {formatDate(item.createdAt)}
                    </span>
                  </div>
                  {showAllPending && (
                    <div className="text-[11px] font-medium text-sky-800 dark:text-sky-300">
                      Makale: {item.articleTitle}
                    </div>
                  )}
                  <p className="text-stone-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {item.commentText}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={moderatingUid === item.commentUid}
                      onClick={() => void handleModerate(item.commentUid, 'approve')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Onayla ve Yayınla</span>
                    </button>
                    <button
                      type="button"
                      disabled={moderatingUid === item.commentUid}
                      onClick={() => void handleModerate(item.commentUid, 'reject')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rose-600 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-3 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reddet</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Comment Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="pt-3 border-t border-stone-200 dark:border-slate-800 space-y-3.5"
      >
        <div className="flex items-start gap-2 text-xs text-stone-600 dark:text-slate-400">
          <Mail className="w-4 h-4 text-[#1E3A8A] dark:text-sky-400 shrink-0 mt-0.5" />
          <span>
            {isEn
              ? 'All submitted comments are sent to emrepelit39@gmail.com for author review. Only approved comments are published below this article; optional email addresses remain strictly confidential.'
              : 'Gönderilen yorumlar onay için doğrudan emrepelit39@gmail.com adresine iletilir. Yalnızca yazar tarafından onaylanan yorumlar bu makalenin altında gösterilir; e-posta adresiniz asla kamuya açık yayınlanmaz.'}
          </span>
        </div>

        {/* Hidden honeypot field */}
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
          className="hidden"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-stone-700 dark:text-slate-300">
              {isEn ? 'Name or Pseudonym *' : 'Ad Soyad veya Takma Ad *'}
            </span>
            <input
              type="text"
              required
              maxLength={80}
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder={isEn ? 'Dr. A. Kaya' : 'Örn. Dr. A. Kaya'}
              className="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-stone-900 dark:text-slate-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-stone-700 dark:text-slate-300">
              {isEn ? 'Institution / Role (Optional)' : 'Kurum / Unvan (İsteğe Bağlı)'}
            </span>
            <input
              type="text"
              maxLength={100}
              value={authorAffiliation}
              onChange={(e) => setAuthorAffiliation(e.target.value)}
              placeholder={isEn ? 'University / R&D Lab' : 'Örn. Üniversite / Ar-Ge'}
              className="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-stone-900 dark:text-slate-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-stone-700 dark:text-slate-300">
              {isEn ? 'Email (Private, Optional)' : 'E-Posta (Gizli, İsteğe Bağlı)'}
            </span>
            <input
              type="email"
              maxLength={120}
              value={authorEmail}
              onChange={(e) => setAuthorEmail(e.target.value)}
              placeholder={isEn ? 'never published publicly' : 'kamuya açık gösterilmez'}
              className="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-stone-900 dark:text-slate-100"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-stone-700 dark:text-slate-300">
              {isEn ? 'Your Comment *' : 'Yorumunuz *'}
            </span>
            <span className="font-mono text-[11px] text-stone-500 tabular-nums">
              {commentText.length} / 2000
            </span>
          </div>
          <textarea
            required
            rows={3}
            maxLength={2000}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={
              isEn
                ? 'Share your scientific observation, philosophical critique, or constructive feedback…'
                : 'Makale hakkındaki bilimsel değerlendirmenizi, felsefi eleştirinizi veya katkınızı yazın…'
            }
            className="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-stone-900 dark:text-slate-100 leading-relaxed"
          />
        </label>

        {/* Explicit KVKK (6698) & EU GDPR (2016/679) Consent Checkbox */}
        <label className="flex items-start gap-2.5 text-xs text-stone-700 dark:text-slate-300 cursor-pointer leading-relaxed">
          <input
            type="checkbox"
            checked={kvkkConsent}
            onChange={(e) => setKvkkConsent(e.target.checked)}
            className="mt-0.5 rounded border-stone-400 shrink-0"
          />
          <span>
            {isEn
              ? 'KVKK (Law No. 6698) & EU GDPR (2016/679) Explicit Consent: I consent to my comment, display name, and optional private email being transmitted to data controller Emre Pelit (emrepelit39@gmail.com) for moderation, and to my display name and comment appearing publicly if approved. I acknowledge my rights of access, portability, and erasure.'
              : '6698 Sayılı KVKK (Madde 5/1, 10) ve AB GDPR (2016/679 Madde 6/1-a) Açık Rıza Onayı: Yorumumun, ad/takma adımın ve isteğe bağlı gizli e-posta adresimin moderasyon amacıyla veri sorumlusu Emre Pelit’e (emrepelit39@gmail.com) iletilmesini, yazar tarafından onaylanması halinde yalnızca ad/takma adım, kurum bilgim ve yorum metnimin kamuya açık yayınlanmasını (e-posta adresimin gizli kalmasını) kabul ediyor; dilediğimde verilerime erişme ve sildirme hakkına sahip olduğumu biliyorum.'}
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-stone-600 dark:text-slate-300">
              {isEn ? 'Human check:' : 'Doğrulama:'} {mathChallenge.a} + {mathChallenge.b} =
            </span>
            <input
              type="text"
              inputMode="numeric"
              required
              value={mathInput}
              onChange={(e) => setMathInput(e.target.value)}
              aria-label="İnsan doğrulama toplamı"
              className="w-16 rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-mono text-center text-stone-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] hover:bg-[#172E6E] text-white px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {submitting
                ? isEn
                  ? 'Sending…'
                  : 'Gönderiliyor…'
                : isEn
                  ? 'Submit for Approval'
                  : 'Yorumu Onaya Gönder'}
            </span>
          </button>
        </div>

        {submitError && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
            {submitError}
          </p>
        )}

        {submitSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{submitSuccess}</span>
          </div>
        )}
      </form>
    </section>
  );
};
