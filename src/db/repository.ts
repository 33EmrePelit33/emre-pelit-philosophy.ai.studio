import { and, desc, eq, sql } from 'drizzle-orm';
import { db, isDatabaseConfigured } from './index.ts';
import {
  analyticsEvents,
  articleComments,
  articleTranslations,
  indexingSnapshots,
  qaEscalations,
  userBookmarks,
  users,
  visitorDemographics,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export interface CachedArticleTranslationPayload {
  title: string;
  subtitle: string;
  abstract: string;
  keyFindings: string[];
  contentParagraphs: string[];
  cachedFromDb?: boolean;
  updatedAt?: string;
}

export async function getCachedArticleTranslation(
  cacheKey: string
): Promise<CachedArticleTranslationPayload | null> {
  if (!isDatabaseConfigured()) return null;
  try {
    const rows = await db
      .select()
      .from(articleTranslations)
      .where(eq(articleTranslations.cacheKey, cacheKey))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      title: row.title,
      subtitle: row.subtitle,
      abstract: row.abstract,
      keyFindings: JSON.parse(row.keyFindingsJson || '[]'),
      contentParagraphs: JSON.parse(row.contentParagraphsJson || '[]'),
      cachedFromDb: true,
      updatedAt: row.updatedAt?.toISOString(),
    };
  } catch (error) {
    console.error('Database translation cache lookup failed:', error);
    throw new Error('Translation cache lookup failed.', { cause: error });
  }
}

export async function upsertArticleTranslation(params: {
  cacheKey: string;
  articleId: string;
  targetLanguage: string;
  title: string;
  subtitle: string;
  abstract: string;
  keyFindings: string[];
  contentParagraphs: string[];
  modelUsed?: string;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const now = new Date();
    const result = await db
      .insert(articleTranslations)
      .values({
        cacheKey: params.cacheKey,
        articleId: params.articleId,
        targetLanguage: params.targetLanguage,
        title: params.title,
        subtitle: params.subtitle || '',
        abstract: params.abstract || '',
        keyFindingsJson: JSON.stringify(params.keyFindings || []),
        contentParagraphsJson: JSON.stringify(params.contentParagraphs || []),
        modelUsed: params.modelUsed || 'gemini',
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: articleTranslations.cacheKey,
        set: {
          title: params.title,
          subtitle: params.subtitle || '',
          abstract: params.abstract || '',
          keyFindingsJson: JSON.stringify(params.keyFindings || []),
          contentParagraphsJson: JSON.stringify(params.contentParagraphs || []),
          modelUsed: params.modelUsed || 'gemini',
          updatedAt: now,
        },
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database translation cache upsert failed:', error);
    throw new Error('Failed to store translation cache entry.', { cause: error });
  }
}

export async function getTranslationCacheStats() {
  if (!isDatabaseConfigured()) {
    return { totalCachedTranslations: 0, byLanguage: {} as Record<string, number> };
  }
  try {
    const rows = await db
      .select({
        targetLanguage: articleTranslations.targetLanguage,
        count: sql<number>`count(*)::int`,
      })
      .from(articleTranslations)
      .groupBy(articleTranslations.targetLanguage);
    const byLanguage: Record<string, number> = {};
    let totalCachedTranslations = 0;
    for (const r of rows) {
      byLanguage[r.targetLanguage] = Number(r.count || 0);
      totalCachedTranslations += Number(r.count || 0);
    }
    return { totalCachedTranslations, byLanguage };
  } catch (error) {
    console.error('Database translation stats query failed:', error);
    throw new Error('Failed to retrieve translation cache statistics.', { cause: error });
  }
}

export async function saveQaEscalation(params: {
  receiptId: string;
  articleId: string;
  articleTitle: string;
  inquiryType: string;
  askerName: string;
  askerEmail: string;
  questionText: string;
  deliveryChannel: string;
  smtpProvider: string;
  deliveredExternally: boolean;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .insert(qaEscalations)
      .values(params)
      .onConflictDoNothing({ target: qaEscalations.receiptId })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database Q&A escalation save failed:', error);
    throw new Error('Failed to persist Q&A escalation.', { cause: error });
  }
}

export async function listQaEscalations(limitCount = 50) {
  if (!isDatabaseConfigured()) return [];
  try {
    return await db
      .select()
      .from(qaEscalations)
      .orderBy(desc(qaEscalations.createdAt))
      .limit(limitCount);
  } catch (error) {
    console.error('Database Q&A escalation query failed:', error);
    throw new Error('Failed to load Q&A escalations.', { cause: error });
  }
}

export async function recordAnalyticsEventDb(params: {
  eventType: string;
  domain?: string;
  articleId?: string;
  language?: string;
  userUid?: string | null;
  payload?: Record<string, unknown>;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .insert(analyticsEvents)
      .values({
        eventType: params.eventType,
        domain: params.domain || '',
        articleId: params.articleId || '',
        language: params.language || 'tr',
        userUid: params.userUid || null,
        payloadJson: JSON.stringify(params.payload || {}),
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database analytics event insert failed:', error);
    throw new Error('Failed to record analytics event.', { cause: error });
  }
}

export interface RealArticleEventTotals {
  views: number;
  reads: number;
  citations: number;
  readingMinutes: number;
  audioMinutes: number;
  videoPlays: number;
  videoWatchSeconds: number;
  simulatorRuns: number;
  pdfDownloads: number;
  uniqueReaders: number;
}

export async function getRealAnalyticsEventsAggregatesDb(): Promise<{
  totalEvents: number;
  byArticleId: Record<string, RealArticleEventTotals>;
  latestEventAt: string | null;
}> {
  if (!isDatabaseConfigured()) {
    return { totalEvents: 0, byArticleId: {}, latestEventAt: null };
  }
  try {
    const rows = await db
      .select({
        articleId: analyticsEvents.articleId,
        payloadJson: analyticsEvents.payloadJson,
        createdAt: analyticsEvents.createdAt,
      })
      .from(analyticsEvents)
      .orderBy(desc(analyticsEvents.createdAt))
      .limit(25000);

    const byArticleId: Record<string, RealArticleEventTotals> = {};
    let latestEventAt: string | null = null;

    for (const row of rows) {
      if (!latestEventAt && row.createdAt) {
        latestEventAt = row.createdAt.toISOString();
      }
      const key = String(row.articleId || '').trim();
      if (!key) continue;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(row.payloadJson || '{}');
      } catch {
        parsed = {};
      }
      if (!byArticleId[key]) {
        byArticleId[key] = {
          views: 0,
          reads: 0,
          citations: 0,
          readingMinutes: 0,
          audioMinutes: 0,
          videoPlays: 0,
          videoWatchSeconds: 0,
          simulatorRuns: 0,
          pdfDownloads: 0,
          uniqueReaders: 0,
        };
      }
      const bucket = byArticleId[key];
      bucket.views += Math.max(0, Math.floor(Number(parsed.viewsDelta) || 0));
      bucket.reads += Math.max(0, Math.floor(Number(parsed.readsDelta) || 0));
      bucket.citations += Math.max(0, Math.floor(Number(parsed.citationsDelta) || 0));
      bucket.readingMinutes += Math.max(0, Math.floor(Number(parsed.readingMinutesDelta) || 0));
      bucket.audioMinutes += Math.max(0, Math.floor(Number(parsed.audioMinutesDelta) || 0));
      bucket.videoPlays += Math.max(0, Math.floor(Number(parsed.videoPlaysDelta) || 0));
      bucket.videoWatchSeconds += Math.max(0, Math.floor(Number(parsed.videoWatchSecondsDelta) || 0));
      bucket.simulatorRuns += Math.max(0, Math.floor(Number(parsed.simulatorRunsDelta) || 0));
      bucket.pdfDownloads += Math.max(0, Math.floor(Number(parsed.pdfDownloadsDelta) || 0));
      bucket.uniqueReaders += Math.max(0, Math.floor(Number(parsed.uniqueReadersDelta) || 0));
    }

    return {
      totalEvents: rows.length,
      byArticleId,
      latestEventAt,
    };
  } catch (error) {
    console.error('Database real analytics aggregation failed:', error);
    return { totalEvents: 0, byArticleId: {}, latestEventAt: null };
  }
}

export interface RealDomainEventTotals {
  views: number;
  reads: number;
  citations: number;
  readingMinutes: number;
  audioMinutes: number;
  videoPlays: number;
  videoWatchSeconds: number;
  simulatorRuns: number;
  pdfDownloads: number;
  uniqueReaders: number;
  eventCount: number;
  firstEventAt: string | null;
  latestEventAt: string | null;
}

export interface RealRecentAnalyticsEventRow {
  id: number;
  domain: string;
  eventType: string;
  articleId: string;
  viewsDelta: number;
  readsDelta: number;
  simulatorRunsDelta: number;
  videoPlaysDelta: number;
  citationsDelta: number;
  summary: string;
  createdAt: string;
}

export async function getRealAnalyticsEventsByDomainDb(): Promise<{
  totalEvents: number;
  earliestEventAt: string | null;
  byDomain: Record<string, RealDomainEventTotals>;
  recentEvents: RealRecentAnalyticsEventRow[];
}> {
  if (!isDatabaseConfigured()) {
    return { totalEvents: 0, earliestEventAt: null, byDomain: {}, recentEvents: [] };
  }
  try {
    const rows = await db
      .select({
        id: analyticsEvents.id,
        domain: analyticsEvents.domain,
        eventType: analyticsEvents.eventType,
        articleId: analyticsEvents.articleId,
        payloadJson: analyticsEvents.payloadJson,
        createdAt: analyticsEvents.createdAt,
      })
      .from(analyticsEvents)
      .orderBy(desc(analyticsEvents.createdAt))
      .limit(25000);

    const byDomain: Record<string, RealDomainEventTotals> = {};
    const recentEvents: RealRecentAnalyticsEventRow[] = [];
    let earliestEventAt: string | null = null;

    for (const row of rows) {
      const domKey = String(row.domain || 'philosophy-emrepelit.ai.studio')
        .trim()
        .toLowerCase();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(row.payloadJson || '{}');
      } catch {
        parsed = {};
      }
      const viewsDelta = Math.max(0, Math.floor(Number(parsed.viewsDelta) || 0));
      const readsDelta = Math.max(0, Math.floor(Number(parsed.readsDelta) || 0));
      const citationsDelta = Math.max(0, Math.floor(Number(parsed.citationsDelta) || 0));
      const readingMinutesDelta = Math.max(0, Math.floor(Number(parsed.readingMinutesDelta) || 0));
      const audioMinutesDelta = Math.max(0, Math.floor(Number(parsed.audioMinutesDelta) || 0));
      const videoPlaysDelta = Math.max(0, Math.floor(Number(parsed.videoPlaysDelta) || 0));
      const videoWatchSecondsDelta = Math.max(
        0,
        Math.floor(Number(parsed.videoWatchSecondsDelta) || 0)
      );
      const simulatorRunsDelta = Math.max(0, Math.floor(Number(parsed.simulatorRunsDelta) || 0));
      const pdfDownloadsDelta = Math.max(0, Math.floor(Number(parsed.pdfDownloadsDelta) || 0));
      const uniqueReadersDelta = Math.max(0, Math.floor(Number(parsed.uniqueReadersDelta) || 0));

      const createdAtIso = row.createdAt ? row.createdAt.toISOString() : new Date().toISOString();
      if (!earliestEventAt || createdAtIso < earliestEventAt) {
        earliestEventAt = createdAtIso;
      }

      if (!byDomain[domKey]) {
        byDomain[domKey] = {
          views: 0,
          reads: 0,
          citations: 0,
          readingMinutes: 0,
          audioMinutes: 0,
          videoPlays: 0,
          videoWatchSeconds: 0,
          simulatorRuns: 0,
          pdfDownloads: 0,
          uniqueReaders: 0,
          eventCount: 0,
          firstEventAt: createdAtIso,
          latestEventAt: createdAtIso,
        };
      }
      const bucket = byDomain[domKey];
      bucket.views += viewsDelta;
      bucket.reads += readsDelta;
      bucket.citations += citationsDelta;
      bucket.readingMinutes += readingMinutesDelta;
      bucket.audioMinutes += audioMinutesDelta;
      bucket.videoPlays += videoPlaysDelta;
      bucket.videoWatchSeconds += videoWatchSecondsDelta;
      bucket.simulatorRuns += simulatorRunsDelta;
      bucket.pdfDownloads += pdfDownloadsDelta;
      bucket.uniqueReaders += uniqueReadersDelta;
      bucket.eventCount += 1;
      if (!bucket.firstEventAt || createdAtIso < bucket.firstEventAt) {
        bucket.firstEventAt = createdAtIso;
      }

      if (
        recentEvents.length < 40 &&
        (viewsDelta > 0 ||
          readsDelta > 0 ||
          simulatorRunsDelta > 0 ||
          videoPlaysDelta > 0 ||
          citationsDelta > 0)
      ) {
        recentEvents.push({
          id: row.id,
          domain: domKey,
          eventType: String(row.eventType || 'PAGE_VIEW'),
          articleId: String(row.articleId || ''),
          viewsDelta,
          readsDelta,
          simulatorRunsDelta,
          videoPlaysDelta,
          citationsDelta,
          summary: String(parsed.metricSummary || parsed.sourcePanel || row.eventType || 'Gerçek Olay'),
          createdAt: createdAtIso,
        });
      }
    }

    return {
      totalEvents: rows.length,
      earliestEventAt,
      byDomain,
      recentEvents,
    };
  } catch (error) {
    console.error('Database per-domain real analytics aggregation failed:', error);
    return { totalEvents: 0, earliestEventAt: null, byDomain: {}, recentEvents: [] };
  }
}

export async function saveIndexingSnapshotDb(params: {
  snapshotType: string;
  propertyOrigin: string;
  totalUrlsSubmitted: number;
  languagesCount: number;
  primaryHttpStatus: number;
  report: Record<string, unknown>;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .insert(indexingSnapshots)
      .values({
        snapshotType: params.snapshotType,
        propertyOrigin: params.propertyOrigin,
        totalUrlsSubmitted: params.totalUrlsSubmitted,
        languagesCount: params.languagesCount,
        primaryHttpStatus: params.primaryHttpStatus,
        reportJson: JSON.stringify(params.report || {}),
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database indexing snapshot save failed:', error);
    throw new Error('Failed to store indexing snapshot.', { cause: error });
  }
}

export async function getRecentIndexingSnapshotsDb(limitCount = 10) {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await db
      .select()
      .from(indexingSnapshots)
      .orderBy(desc(indexingSnapshots.createdAt))
      .limit(limitCount);
    return rows.map((r) => ({
      id: r.id,
      snapshotType: r.snapshotType,
      propertyOrigin: r.propertyOrigin,
      totalUrlsSubmitted: r.totalUrlsSubmitted,
      languagesCount: r.languagesCount,
      primaryHttpStatus: r.primaryHttpStatus,
      createdAt: r.createdAt?.toISOString(),
    }));
  } catch (error) {
    console.error('Database indexing snapshot lookup failed:', error);
    throw new Error('Failed to fetch recent indexing snapshots.', { cause: error });
  }
}

export async function getUserBookmarksDb(userUid: string) {
  if (!isDatabaseConfigured()) return [];
  try {
    return await db
      .select()
      .from(userBookmarks)
      .where(eq(userBookmarks.userUid, userUid))
      .orderBy(desc(userBookmarks.updatedAt));
  } catch (error) {
    console.error('Database user bookmarks query failed:', error);
    throw new Error('Failed to fetch user bookmarks.', { cause: error });
  }
}

export async function upsertUserBookmarkDb(params: {
  userUid: string;
  articleId: string;
  isBookmarked: boolean;
  isRead: boolean;
  progressPercent: number;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const now = new Date();
    const result = await db
      .insert(userBookmarks)
      .values({
        userUid: params.userUid,
        articleId: params.articleId,
        isBookmarked: params.isBookmarked,
        isRead: params.isRead,
        progressPercent: Math.max(0, Math.min(100, Math.round(params.progressPercent))),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [userBookmarks.userUid, userBookmarks.articleId],
        set: {
          isBookmarked: params.isBookmarked,
          isRead: params.isRead,
          progressPercent: Math.max(0, Math.min(100, Math.round(params.progressPercent))),
          updatedAt: now,
        },
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database user bookmark upsert failed:', error);
    throw new Error('Failed to update user bookmark.', { cause: error });
  }
}

// GDPR Art. 15 & 20 / KVKK Madde 11: Full Data Subject Access & Portability Export
export async function exportUserPersonalDataDb(userUid: string, email: string) {
  if (!isDatabaseConfigured()) {
    return {
      profile: null,
      bookmarks: [],
      analyticsEvents: [],
      qaInquiries: [],
      articleComments: [],
    };
  }
  try {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const [profileRows, bookmarkRows, eventRows, qaRows, commentRows] = await Promise.all([
      db.select().from(users).where(eq(users.uid, userUid)).limit(1),
      db.select().from(userBookmarks).where(eq(userBookmarks.userUid, userUid)),
      db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.userUid, userUid))
        .orderBy(desc(analyticsEvents.createdAt))
        .limit(200),
      cleanEmail
        ? db
            .select()
            .from(qaEscalations)
            .where(sql`lower(${qaEscalations.askerEmail}) = ${cleanEmail}`)
            .orderBy(desc(qaEscalations.createdAt))
            .limit(200)
        : Promise.resolve([]),
      cleanEmail
        ? db
            .select({
              commentUid: articleComments.commentUid,
              articleId: articleComments.articleId,
              articleTitle: articleComments.articleTitle,
              authorName: articleComments.authorName,
              authorAffiliation: articleComments.authorAffiliation,
              commentText: articleComments.commentText,
              status: articleComments.status,
              kvkkConsentAccepted: articleComments.kvkkConsentAccepted,
              createdAt: articleComments.createdAt,
            })
            .from(articleComments)
            .where(sql`lower(${articleComments.authorEmail}) = ${cleanEmail}`)
            .orderBy(desc(articleComments.createdAt))
            .limit(200)
        : Promise.resolve([]),
    ]);

    return {
      profile: profileRows[0] || null,
      bookmarks: bookmarkRows,
      analyticsEvents: eventRows,
      qaInquiries: qaRows,
      articleComments: commentRows,
    };
  } catch (error) {
    console.error('Database GDPR/KVKK data export failed:', error);
    throw new Error('Failed to export personal data.', { cause: error });
  }
}

// GDPR Art. 17 ("Right to be Forgotten") / KVKK Madde 7 & 11: Permanent Personal Data Erasure
export async function deleteUserPersonalDataDb(userUid: string, email: string) {
  if (!isDatabaseConfigured()) {
    return {
      deletedBookmarks: 0,
      anonymizedAnalytics: 0,
      deletedQaRecords: 0,
      deletedComments: 0,
      deletedProfile: false,
    };
  }
  try {
    const cleanEmail = String(email || '').trim().toLowerCase();

    const deletedBookmarksRows = await db
      .delete(userBookmarks)
      .where(eq(userBookmarks.userUid, userUid))
      .returning({ id: userBookmarks.id });

    const anonymizedEventsRows = await db
      .update(analyticsEvents)
      .set({ userUid: null })
      .where(eq(analyticsEvents.userUid, userUid))
      .returning({ id: analyticsEvents.id });

    let deletedQaCount = 0;
    let deletedCommentsCount = 0;
    if (cleanEmail) {
      const deletedQaRows = await db
        .delete(qaEscalations)
        .where(sql`lower(${qaEscalations.askerEmail}) = ${cleanEmail}`)
        .returning({ id: qaEscalations.id });
      deletedQaCount = deletedQaRows.length;

      const deletedCommentRows = await db
        .delete(articleComments)
        .where(sql`lower(${articleComments.authorEmail}) = ${cleanEmail}`)
        .returning({ id: articleComments.id });
      deletedCommentsCount = deletedCommentRows.length;
    }

    const deletedUserRows = await db
      .delete(users)
      .where(eq(users.uid, userUid))
      .returning({ id: users.id });

    return {
      deletedBookmarks: deletedBookmarksRows.length,
      anonymizedAnalytics: anonymizedEventsRows.length,
      deletedQaRecords: deletedQaCount,
      deletedComments: deletedCommentsCount,
      deletedProfile: deletedUserRows.length > 0,
    };
  } catch (error) {
    console.error('Database GDPR/KVKK data erasure failed:', error);
    throw new Error('Failed to erase personal data.', { cause: error });
  }
}

// ============================================================================
// Moderated Per-Article Comments (KVKK/GDPR Compliant · Approved-Only Public)
// ============================================================================

export async function createArticleCommentDb(params: {
  commentUid: string;
  articleId: string;
  articleTitle: string;
  authorName: string;
  authorAffiliation: string;
  authorEmail: string;
  commentText: string;
  kvkkConsentAccepted: boolean;
  emailDelivered: boolean;
  emailProvider: string;
  moderationTokenHash: string;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .insert(articleComments)
      .values({
        commentUid: params.commentUid,
        articleId: params.articleId,
        articleTitle: params.articleTitle,
        authorName: params.authorName,
        authorAffiliation: params.authorAffiliation,
        authorEmail: params.authorEmail,
        commentText: params.commentText,
        status: 'pending',
        kvkkConsentAccepted: params.kvkkConsentAccepted,
        kvkkConsentAt: new Date(),
        emailDelivered: params.emailDelivered,
        emailProvider: params.emailProvider,
        moderationTokenHash: params.moderationTokenHash,
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database article comment insert failed:', error);
    throw new Error('Failed to store article comment.', { cause: error });
  }
}

export async function listApprovedArticleCommentsDb(articleId: string) {
  if (!isDatabaseConfigured()) return [];
  try {
    return await db
      .select({
        commentUid: articleComments.commentUid,
        articleId: articleComments.articleId,
        authorName: articleComments.authorName,
        authorAffiliation: articleComments.authorAffiliation,
        commentText: articleComments.commentText,
        moderatedAt: articleComments.moderatedAt,
        createdAt: articleComments.createdAt,
      })
      .from(articleComments)
      .where(
        and(
          eq(articleComments.articleId, articleId),
          eq(articleComments.status, 'approved')
        )
      )
      .orderBy(desc(articleComments.createdAt))
      .limit(100);
  } catch (error) {
    console.error('Database approved comments lookup failed:', error);
    return [];
  }
}

export async function listApprovedCommentCountsByArticleDb(): Promise<Record<string, number>> {
  if (!isDatabaseConfigured()) return {};
  try {
    const rows = await db
      .select({
        articleId: articleComments.articleId,
        count: sql<number>`count(*)::int`,
      })
      .from(articleComments)
      .where(eq(articleComments.status, 'approved'))
      .groupBy(articleComments.articleId);
    const map: Record<string, number> = {};
    for (const r of rows) {
      map[r.articleId] = Number(r.count || 0);
    }
    return map;
  } catch (error) {
    console.error('Database comment counts query failed:', error);
    return {};
  }
}

export async function listModerationCommentsDb(statusFilter?: string, limitCount = 100) {
  if (!isDatabaseConfigured()) return [];
  try {
    const query = db
      .select({
        commentUid: articleComments.commentUid,
        articleId: articleComments.articleId,
        articleTitle: articleComments.articleTitle,
        authorName: articleComments.authorName,
        authorAffiliation: articleComments.authorAffiliation,
        authorEmail: articleComments.authorEmail,
        commentText: articleComments.commentText,
        status: articleComments.status,
        kvkkConsentAccepted: articleComments.kvkkConsentAccepted,
        emailDelivered: articleComments.emailDelivered,
        emailProvider: articleComments.emailProvider,
        moderatedAt: articleComments.moderatedAt,
        moderatedBy: articleComments.moderatedBy,
        createdAt: articleComments.createdAt,
      })
      .from(articleComments);

    if (statusFilter && ['pending', 'approved', 'rejected'].includes(statusFilter)) {
      return await query
        .where(eq(articleComments.status, statusFilter))
        .orderBy(desc(articleComments.createdAt))
        .limit(limitCount);
    }
    return await query.orderBy(desc(articleComments.createdAt)).limit(limitCount);
  } catch (error) {
    console.error('Database moderation comments query failed:', error);
    return [];
  }
}

export async function getArticleCommentByUidDb(commentUid: string) {
  if (!isDatabaseConfigured()) return null;
  try {
    const rows = await db
      .select()
      .from(articleComments)
      .where(eq(articleComments.commentUid, commentUid))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database article comment lookup failed:', error);
    return null;
  }
}

export async function moderateArticleCommentDb(
  commentUid: string,
  status: 'approved' | 'rejected',
  moderatedBy: string
) {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .update(articleComments)
      .set({
        status,
        moderatedAt: new Date(),
        moderatedBy,
      })
      .where(eq(articleComments.commentUid, commentUid))
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database article comment moderation failed:', error);
    throw new Error('Failed to update comment moderation status.', { cause: error });
  }
}

// ============================================================================
// KVKK/GDPR Anonymized Visitor Demographics (Zero PII, Opt-In Contribution)
// ============================================================================

export async function recordVisitorDemographicDb(params: {
  regionCode: string;
  educationLevel: string;
  sectorCode: string;
}) {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await db
      .insert(visitorDemographics)
      .values({
        regionCode: params.regionCode,
        educationLevel: params.educationLevel,
        sectorCode: params.sectorCode,
        kvkkConsentAccepted: true,
      })
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Database visitor demographic insert failed:', error);
    throw new Error('Failed to record anonymized visitor demographic profile.', { cause: error });
  }
}

export async function getVisitorDemographicAggregatesDb() {
  if (!isDatabaseConfigured()) {
    return {
      totalOptInResponses: 0,
      byRegion: {} as Record<string, number>,
      byEducation: {} as Record<string, number>,
      bySector: {} as Record<string, number>,
      crossRegionEducation: {} as Record<string, Record<string, number>>,
    };
  }
  try {
    const rows = await db
      .select({
        regionCode: visitorDemographics.regionCode,
        educationLevel: visitorDemographics.educationLevel,
        sectorCode: visitorDemographics.sectorCode,
      })
      .from(visitorDemographics)
      .limit(10000);

    const byRegion: Record<string, number> = {};
    const byEducation: Record<string, number> = {};
    const bySector: Record<string, number> = {};
    const crossRegionEducation: Record<string, Record<string, number>> = {};

    for (const r of rows) {
      byRegion[r.regionCode] = (byRegion[r.regionCode] || 0) + 1;
      byEducation[r.educationLevel] = (byEducation[r.educationLevel] || 0) + 1;
      bySector[r.sectorCode] = (bySector[r.sectorCode] || 0) + 1;
      if (!crossRegionEducation[r.regionCode]) {
        crossRegionEducation[r.regionCode] = {};
      }
      crossRegionEducation[r.regionCode][r.educationLevel] =
        (crossRegionEducation[r.regionCode][r.educationLevel] || 0) + 1;
    }

    return {
      totalOptInResponses: rows.length,
      byRegion,
      byEducation,
      bySector,
      crossRegionEducation,
    };
  } catch (error) {
    console.error('Database visitor demographics aggregation failed:', error);
    return {
      totalOptInResponses: 0,
      byRegion: {},
      byEducation: {},
      bySector: {},
      crossRegionEducation: {},
    };
  }
}

