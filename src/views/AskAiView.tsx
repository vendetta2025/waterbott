import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Bot,
  Send,
  Database,
  CheckCircle2,
  MapPin,
  Droplets,
  AlertTriangle,
  RotateCcw,
  Compass,
  ArrowRight,
  User,
} from 'lucide-react';
import {
  Building,
  DiscoveryConversationState,
  RecommendationQuery,
  RecommendationResult,
  GeoCoordinates,
} from '../types';
import { fetchRecommendations, sendAssistantChatMessage } from '../services/api';

interface AskAiViewProps {
  buildings?: Building[];
  onNavigateHome: () => void;
  onNavigateFind: (buildingId?: string, floor?: number) => void;
}

const SAMPLE_QUESTIONS = [
  'Where is the nearest cold water dispenser in Block 34?',
  'Is the 2nd floor water dispenser in Block 28 currently operational?',
  'Which water point was verified most recently in the Central Library?',
  'Recommend working chilled dispensers near Block 38',
];

// Lightweight casual-chat detector used ONLY in local deterministic fallback mode
function getCasualFallbackReply(text: string): string | null {
  const normalized = text.toLowerCase().trim().replace(/[!?.]+$/g, '');
  if (
    /^(hi|hey|hello|hii+|yo|sup|hola|namaste|good morning|good afternoon|good evening)(\s+(there|lol|lmao|bro|mate|bot|buddy))?$/.test(
      normalized
    )
  ) {
    return "Hey! I'm the Empty Bottle campus water assistant. Tell me which LPU building you're in—like Block 34, Block 28, or Central Library—and I'll find the closest working water dispenser for you.";
  }
  if (/^(thanks|thank you|thx|ty|tysm|cheers|appreciate it)(\s+(a lot|so much|lol|bro|mate))?$/.test(normalized)) {
    return "You're welcome! Stay hydrated—let me know whenever you need another water point on campus.";
  }
  if (/^(ok|okay|cool|nice|great|awesome|got it|sounds good|bye|goodbye|cya|lol|haha)$/.test(normalized)) {
    return 'Sounds good! Drop a building name or tap the compass icon anytime you need a refill.';
  }
  if (/^(who are you|what can you do|help)$/.test(normalized)) {
    return 'I help LPU students find working, chilled, or RO-purified water dispensers by building and floor. Just ask something like "Cold water in Block 34" or tap the compass icon to share your GPS location.';
  }
  return null;
}

export const AskAiView: React.FC<AskAiViewProps> = ({
  buildings = [],
  onNavigateHome,
  onNavigateFind,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  // Multi-Turn Typed Conversation State
  const [conversationState, setConversationState] = useState<DiscoveryConversationState>({
    preferences: {
      chilledOnly: false,
      roPurifiedOnly: false,
      operationalOnly: true,
    },
    lastReturnedWaterPointIds: [],
    conversationHistory: [],
  });

  useEffect(() => {
    if (conversationState.conversationHistory.length > 0 || loading) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [conversationState.conversationHistory.length, loading]);

  // Local deterministic parser used as automatic fallback when Gemini is unavailable
  const parseQueryFromText = (
    text: string,
    existingContext?: DiscoveryConversationState
  ): RecommendationQuery => {
    const lower = text.toLowerCase();
    const query: RecommendationQuery = {
      operationalOnly: existingContext?.preferences.operationalOnly ?? true,
    };

    // 1. Check for building match
    for (const b of buildings) {
      if (
        lower.includes(b.name.toLowerCase()) ||
        lower.includes(b.code.toLowerCase()) ||
        (b.name.toLowerCase().includes('library') && lower.includes('library'))
      ) {
        query.buildingId = b.id;
        query.buildingName = b.name;
        break;
      }
    }

    // Fall back to previous building if this is a follow-up
    if (!query.buildingId && existingContext?.currentLocation?.buildingId) {
      query.buildingId = existingContext.currentLocation.buildingId;
      query.buildingName = existingContext.currentLocation.buildingName;
    }

    // 2. Check for floor level
    const floorMatch =
      lower.match(/(?:floor|level|flr)\s*(\d+)/i) ||
      lower.match(/(\d+)(?:st|nd|rd|th)\s*floor/i);
    if (floorMatch && floorMatch[1]) {
      query.floor = parseInt(floorMatch[1], 10);
      query.studentFloor = query.floor;
    } else if (lower.includes('ground floor') || lower.includes('ground level')) {
      query.floor = 0;
      query.studentFloor = 0;
    } else if (
      existingContext?.selectedFloor !== undefined &&
      existingContext.selectedFloor !== 'all'
    ) {
      query.floor = existingContext.selectedFloor;
      query.studentFloor = existingContext.selectedFloor;
    }

    // 3. Check for chilled/cold preferences
    if (lower.includes('cold') || lower.includes('chilled') || lower.includes('chiller')) {
      query.requiresChilled = true;
    } else if (existingContext?.preferences.chilledOnly) {
      query.requiresChilled = true;
    }

    // 4. Check for RO preference
    if (lower.includes('ro') || lower.includes('purified') || lower.includes('filter')) {
      query.requiresRoPurified = true;
    }

    // 5. If this is a refinement question and we have previous candidate IDs, pass them
    if (
      (lower.includes('which one') || lower.includes('which of') || lower.includes('from these')) &&
      existingContext &&
      existingContext.lastReturnedWaterPointIds.length > 0
    ) {
      query.candidateWaterPointIds = existingContext.lastReturnedWaterPointIds;
    }

    return query;
  };

  // Apply assistant reply + optional recommendation result into conversation state
  const commitAssistantReply = (
    replyText: string,
    result: RecommendationResult | null,
    appliedQuery?: RecommendationQuery
  ) => {
    setConversationState((prev) => {
      const newIds = result ? result.recommendations.map((r) => r.waterPoint.id) : [];
      const resolvedBuilding = result?.resolvedLocation?.building;

      return {
        ...prev,
        currentLocation: resolvedBuilding
          ? {
              type: 'building',
              buildingId: resolvedBuilding.id,
              buildingName: resolvedBuilding.name,
              buildingCode: resolvedBuilding.code,
            }
          : appliedQuery?.geoCoordinates
          ? {
              type: 'geo',
              geoCoordinates: appliedQuery.geoCoordinates,
            }
          : prev.currentLocation,
        selectedFloor:
          appliedQuery?.floor !== undefined ? appliedQuery.floor : prev.selectedFloor,
        preferences: {
          chilledOnly: appliedQuery?.requiresChilled ?? prev.preferences.chilledOnly,
          roPurifiedOnly: appliedQuery?.requiresRoPurified ?? prev.preferences.roPurifiedOnly,
          operationalOnly: appliedQuery?.operationalOnly ?? prev.preferences.operationalOnly,
        },
        lastReturnedWaterPointIds:
          newIds.length > 0 ? newIds : prev.lastReturnedWaterPointIds,
        conversationHistory: [
          ...prev.conversationHistory,
          {
            role: 'assistant',
            text: replyText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            ...(result ? { resultSnapshot: result } : {}),
          },
        ],
      };
    });
  };

  // Direct deterministic recommendation call (used for explicit GPS / quick-select / fallback)
  const executeDeterministicQuery = async (
    query: RecommendationQuery,
    userText: string,
    appendUserMessage = true
  ) => {
    setLoading(true);
    setErrorMessage(null);

    if (appendUserMessage) {
      setConversationState((prev) => ({
        ...prev,
        conversationHistory: [
          ...prev.conversationHistory,
          {
            role: 'student',
            text: userText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ],
      }));
    }

    try {
      const result = await fetchRecommendations(query);
      commitAssistantReply(result.message, result, query);
    } catch (err: any) {
      console.error('Recommendation fetch failed:', err);
      setErrorMessage(err?.message || 'Could not connect to recommendation engine.');
    } finally {
      setLoading(false);
    }
  };

  // Primary conversational chat submission: calls POST /api/assistant/chat (Gemini function calling)
  // and falls back automatically to the local deterministic parser if Gemini is unavailable.
  const sendConversationalMessage = async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || loading) return;

    const snapshotState = conversationState;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setLoading(true);
    setErrorMessage(null);
    setConversationState((prev) => ({
      ...prev,
      conversationHistory: [
        ...prev.conversationHistory,
        { role: 'student', text: trimmed, timestamp },
      ],
    }));

    try {
      const chatRes = await sendAssistantChatMessage({
        message: trimmed,
        history: snapshotState.conversationHistory.map((m) => ({
          role: m.role,
          text: m.text,
        })),
        context: {
          buildingId: snapshotState.currentLocation?.buildingId,
          buildingName: snapshotState.currentLocation?.buildingName,
          buildingCode: snapshotState.currentLocation?.buildingCode,
          floor: snapshotState.selectedFloor,
          geoCoordinates: snapshotState.currentLocation?.geoCoordinates,
          preferences: snapshotState.preferences,
          lastReturnedWaterPointIds: snapshotState.lastReturnedWaterPointIds,
        },
      });

      commitAssistantReply(
        chatRes.reply,
        chatRes.recommendationResult,
        chatRes.appliedQuery
      );
      setLoading(false);
    } catch (err: any) {
      // Automatic fallback when GEMINI_API_KEY is missing or Gemini API is temporarily unavailable
      console.warn('Assistant chat falling back to local deterministic parser:', err?.message);

      const casualReply = getCasualFallbackReply(trimmed);
      if (casualReply) {
        commitAssistantReply(casualReply, null);
        setLoading(false);
        return;
      }

      const fallbackQuery = parseQueryFromText(trimmed, snapshotState);
      await executeDeterministicQuery(fallbackQuery, trimmed, false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || loading) return;
    const text = inputValue.trim();
    setInputValue('');
    sendConversationalMessage(text);
  };

  const handleSelectSample = (sample: string) => {
    if (loading) return;
    setInputValue('');
    sendConversationalMessage(sample);
  };

  // Explicit user permission geolocation request
  const handleRequestGeolocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Geolocation is not supported by your browser.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const geoCoords: GeoCoordinates = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        const query: RecommendationQuery = {
          geoCoordinates: geoCoords,
          operationalOnly: true,
        };
        executeDeterministicQuery(query, 'Find water points near my current GPS location', true);
      },
      (err) => {
        setLoading(false);
        setErrorMessage(
          `Location permission declined or unavailable (${err.message}). Please name your building instead.`
        );
      },
      { timeout: 8000 }
    );
  };

  // Follow-up refinement action
  const handleRefineChilled = () => {
    if (loading) return;
    const query: RecommendationQuery = {
      buildingId: conversationState.currentLocation?.buildingId,
      geoCoordinates: conversationState.currentLocation?.geoCoordinates,
      floor: conversationState.selectedFloor,
      requiresChilled: true,
      candidateWaterPointIds: conversationState.lastReturnedWaterPointIds,
      operationalOnly: true,
    };
    executeDeterministicQuery(query, 'Filter for chilled water dispensers only', true);
  };

  const handleResetConversation = () => {
    setConversationState({
      preferences: {
        chilledOnly: false,
        roPurifiedOnly: false,
        operationalOnly: true,
      },
      lastReturnedWaterPointIds: [],
      conversationHistory: [],
    });
    setErrorMessage(null);
  };

  const history = conversationState.conversationHistory;

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-16">
      {/* Navigation Kicker */}
      <div className="flex items-center justify-between">
        <button
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Overview</span>
        </button>

        {history.length > 0 && (
          <button
            onClick={handleResetConversation}
            className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 sm:px-7 sm:py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-teal-800 text-xs font-semibold mb-1">
              <Bot className="w-4 h-4 text-teal-700" />
              <span>Empty Bottle Campus Assistant</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Ask about campus drinking water.
            </h1>
          </div>

          {conversationState.currentLocation && (
            <div className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 font-medium shrink-0 flex items-center gap-1.5 self-start sm:self-center">
              <MapPin className="w-3.5 h-3.5 text-teal-700" />
              <span>
                Context: {conversationState.currentLocation.buildingName || 'Shared GPS'}
              </span>
            </div>
          )}
        </div>

        {/* Chat Thread Body */}
        <div className="p-5 sm:p-6 space-y-5 min-h-[340px] max-h-[62vh] overflow-y-auto bg-slate-50/40">
          {/* Welcome + Sample Prompts when thread is empty */}
          {history.length === 0 ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-teal-900 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 text-xs text-slate-700 space-y-2 shadow-2xs max-w-[90%]">
                  <p className="leading-relaxed text-slate-800">
                    Hi! Ask me anything about drinking water points at LPU—like finding chilled RO dispensers in your block, checking if a floor tap is operational, or sharing GPS to locate the nearest verified point.
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <Database className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>All dispenser facts are grounded in verified campus records—no invented distances or unverified taps.</span>
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 mb-2 pl-1">
                  Try asking:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SAMPLE_QUESTIONS.map((question, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSelectSample(question)}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/40 text-left text-xs text-slate-700 transition-colors cursor-pointer shadow-2xs"
                    >
                      &ldquo;{question}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((msg, msgIdx) => {
                const isStudent = msg.role === 'student';
                const isLastMessage = msgIdx === history.length - 1;
                const snapshot = msg.resultSnapshot;

                if (isStudent) {
                  return (
                    <div key={msgIdx} className="flex items-end justify-end gap-2.5">
                      <div className="max-w-[85%] sm:max-w-[78%] space-y-1">
                        <div className="bg-teal-800 text-white rounded-2xl rounded-br-sm px-4 py-2.5 text-xs leading-relaxed shadow-2xs">
                          {msg.text}
                        </div>
                        <div className="text-[10px] text-slate-400 text-right pr-1">
                          {msg.timestamp}
                        </div>
                      </div>
                      <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mb-4">
                        <User className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msgIdx} className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-teal-900 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      <Bot className="w-3.5 h-3.5" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-2.5 max-w-[92%] sm:max-w-[88%]">
                      {/* Conversational Assistant Bubble */}
                      <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 text-xs text-slate-800 leading-relaxed shadow-2xs whitespace-pre-line">
                        {msg.text}
                      </div>

                      {/* Optional Location Quick-Select when tool requested location */}
                      {snapshot && snapshot.status === 'needs_location' && (
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs space-y-2">
                          <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                            <MapPin className="w-3.5 h-3.5 text-amber-700" />
                            <span>Pick your building or share GPS:</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {buildings.slice(0, 5).map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() =>
                                  executeDeterministicQuery(
                                    { buildingId: b.id, operationalOnly: true },
                                    `I am at ${b.name}`,
                                    true
                                  )
                                }
                                className="px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-950 text-xs font-semibold hover:bg-amber-100 cursor-pointer transition-colors"
                              >
                                {b.name}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={handleRequestGeolocation}
                              className="px-2.5 py-1 rounded-md bg-teal-800 text-white text-xs font-semibold hover:bg-teal-900 cursor-pointer flex items-center gap-1 transition-colors"
                            >
                              <Compass className="w-3.5 h-3.5" />
                              <span>Share Location</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Ranked Dispenser Cards when tool returned matches */}
                      {snapshot && snapshot.recommendations.length > 0 && (
                        <div className="space-y-2.5">
                          {isLastMessage && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold text-slate-500">
                                Quick filter:
                              </span>
                              <button
                                type="button"
                                onClick={handleRefineChilled}
                                disabled={loading}
                                className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 bg-white hover:border-teal-700 hover:bg-teal-50 text-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Droplets className="w-3 h-3 text-teal-700" />
                                <span>Chilled Water Only</span>
                              </button>
                            </div>
                          )}

                          {snapshot.recommendations.map((ranked, idx) => {
                            const wp = ranked.waterPoint;
                            return (
                              <div
                                key={`${msgIdx}-${wp.id}`}
                                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-2 hover:border-slate-300 transition-all"
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="w-5 h-5 rounded-full bg-teal-800 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900">
                                        {ranked.building.name} ·{' '}
                                        {wp.floorNumber === 0
                                          ? 'Ground Floor'
                                          : `Floor ${wp.floorNumber}`}
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-500">
                                        Score {ranked.score}
                                      </span>
                                      {typeof ranked.distanceMeters === 'number' && (
                                        <span className="text-[10px] font-mono font-semibold text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                                          ~{Math.round(ranked.distanceMeters)}m
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-700 font-medium mt-1 flex items-center gap-1.5">
                                      <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                      <span>{wp.locationDetails}</span>
                                    </p>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => onNavigateFind(wp.buildingId, wp.floorNumber)}
                                    className="py-1 px-2.5 rounded-md text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 transition-colors shrink-0 cursor-pointer flex items-center gap-1"
                                  >
                                    <span>View</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                </div>

                                <div className="pt-0.5 flex flex-wrap gap-1.5">
                                  {ranked.matchReasons.map((reason, rIdx) => (
                                    <span
                                      key={rIdx}
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-800 bg-emerald-50/80 px-2 py-0.5 rounded border border-emerald-200"
                                    >
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                      <span>{reason}</span>
                                    </span>
                                  ))}

                                  {ranked.caveats.map((caveat, cIdx) => (
                                    <span
                                      key={cIdx}
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 bg-amber-50/80 px-2 py-0.5 rounded border border-amber-200"
                                    >
                                      <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                      <span>{caveat}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="text-[10px] text-slate-400 pl-1">{msg.timestamp}</div>
                    </div>
                  </div>
                );
              })}

              {/* Typing indicator */}
              {loading && (
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-teal-900 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 text-xs text-slate-500 flex items-center gap-2 shadow-2xs">
                    <div className="w-3.5 h-3.5 border-2 border-teal-800 border-t-transparent rounded-full animate-spin" />
                    <span>Thinking...</span>
                  </div>
                </div>
              )}

              <div ref={threadEndRef} />
            </div>
          )}
        </div>

        {/* Error notice */}
        {errorMessage && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Chat Input Footer */}
        <form
          onSubmit={handleSend}
          className="p-4 sm:px-6 sm:py-4 border-t border-slate-200 bg-white"
        >
          <div className="relative flex items-center gap-2">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Say hi, or ask e.g. 'Cold water in Block 34'..."
              className="flex-1 pl-3.5 pr-20 py-2.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 placeholder-slate-400"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={handleRequestGeolocation}
                disabled={loading}
                title="Use current GPS location (explicit permission only)"
                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-teal-800 disabled:opacity-40 transition-colors cursor-pointer"
                aria-label="Share current GPS location"
              >
                <Compass className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={!inputValue.trim() || loading}
                className="p-1.5 rounded-md bg-teal-800 hover:bg-teal-900 disabled:opacity-40 text-white transition-colors cursor-pointer"
                title="Send message"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
