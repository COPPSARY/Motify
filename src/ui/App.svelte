<script lang="ts">
  import { onMount, tick } from "svelte";
  import { t } from "../i18n";
  import LangSwitch from "../i18n/LangSwitch.svelte";
  import type { AppMode } from "../app/mode";
  import {
    BRAND_ROUTE,
    homePageFromPath,
    homePagePath,
    type HomePageRoute,
  } from "../app/routes";
  import { currentMotionlyUser, signOut } from "../auth";
  import type { MotionlyUser } from "../auth";
  import AuthDialog from "./auth/AuthDialog.svelte";
  import CreditsBadge from "./cloud/CreditsBadge.svelte";
  import BillingPage from "./cloud/BillingPage.svelte";
  import ReceiptDialog from "./cloud/ReceiptDialog.svelte";
  import DiscountOffer from "./cloud/DiscountOffer.svelte";
  import { get } from "svelte/store";
  import { motifySiteHref, PRICING_URL } from "../api/config";
  import { filmLimit } from "../cloud/film-limits";
  import {
    applyServerCharge,
    cannotAfford,
    clearLastCharge,
    creditBalance,
    creditEstimate,
    FOOTAGE_EDIT_CREDITS,
    lastCreditCharge,
    promptOutOfCredits,
    refreshCredits,
    resetCredits,
  } from "../stores/credits";
  import { ApiRequestError } from "../api/client";
  import {
    ArrowLeft,
    Braces,
    ChevronsUpDown,
    CirclePlay,
    CreditCard,
    Crown,
    Download,
    Eye,
    EyeOff,
    FileText,
    Film,
    FolderOpen,
    Gift,
    Image as ImageIcon,
    LayoutGrid,
    Layers3,
    LifeBuoy,
    LogOut,
    Mail,
    Menu,
    Maximize2,
    Minus,
    Pause,
    Play,
    Plus,
    Save,
    Search,
    Settings,
    Copy,
    Check,
    Sparkles,
    ArrowUp,
    Type as TypeIcon,
    Upload,
    Volume2,
    VolumeX,
    X,
  } from "lucide-svelte";
  import { createDynamicComposition } from "../composition/dynamic-compiler";
  import { createGeneratedAdapterSource } from "../composition/generated-adapter";
  import {
    applyEditorField,
    editorGroupTextTarget,
    editorFieldValue,
    readEditorGroup,
  } from "../composition/editor-schema";
  import { hydratePresetAssets } from "../compositions/preset-assets";
  import type { DirectAiResult } from "../ai/direct-ai";
  import {
    loadGenerationPipeline,
    type GenerationPipeline,
  } from "../ai/load-generation-pipeline";
  import {
    CloudApiError,
    GenerationJobLostError,
    ProjectsApi,
    type AudioTrack,
    type BillingPlanId,
    type FilmRequest,
    type WorkspaceSubscription,
    type PromotionBanner as PromotionBannerData,
    type GenerationEffort,
    type GenerationModel,
    type GuidedToolRequest,
    type Storyboard,
    type WorkspaceAsset,
    type WorkspaceSummary,
  } from "../cloud/projects-api";
  import {
    type BrandProfileSummary,
    type BrandResource,
  } from "../cloud/brand-dna";
  import type { GenerationPlanMemory } from "../ai/generation-guidance";
  import type { GenerationBasis } from "../ai/generation-basis";
  import {
    blankProjectFiles,
    blankScenes,
    createBlankComposition,
  } from "./blank-project";
  import CloudProjectGallery from "../cloud/CloudProjectGallery.svelte";
  import { carryEditorState } from "../composition/editor-state-carry";
  import EarlyNoticeCard from "./EarlyNoticeCard.svelte";
  import PromotionBanner from "./PromotionBanner.svelte";
  import ExportDialog from "./ExportDialog.svelte";
  import TourCoach from "../onboarding/TourCoach.svelte";
  import {
    TOUR_STEPS,
    isNewAccountLanding,
    resumeIndex,
  } from "../onboarding/tour";
  import {
    ASPECT_NAMES,
    aspectLabel,
    canvasShapeName,
  } from "../composition/aspect-names";
  import { startWelcome } from "../onboarding/begin";
  import { takeInterests } from "../onboarding/interests";
  import {
    fetchOnboarding,
    updateOnboarding,
    type OnboardingProfile,
    type OnboardingRating,
  } from "../api/onboarding";
  import {
    fetchAvailablePlans,
    type BillingPlanOffer,
  } from "../api/billing-plans";
  import WelcomeFlow from "../onboarding/WelcomeFlow.svelte";
  import FirstVideoWait from "../onboarding/FirstVideoWait.svelte";
  import FirstVideoDone from "../onboarding/FirstVideoDone.svelte";
  import {
    FIRST_RUN_STEPS,
    TYPICAL_VIDEO_CREDITS,
    awaitingFirstVideo,
    planOfferDue,
    goalById,
    welcomeNotes,
  } from "../onboarding/first-video";
  import { welcomeProfile, type WelcomeAnswers } from "../onboarding/welcome";
  import { videoTypeOf } from "../footage/recipes";
  import { drawCover, renderAuthoredFrame } from "../composition/frame-render";
  import { captureThumbnail } from "../composition/thumbnail";
  import {
    CANVAS_ASPECTS,
    DEFAULT_CANVAS,
    authoredCanvas,
    canvasAspectForSize,
    canvasSize,
    frameLayout,
    frameTransform,
    isCanvasAspect,
    isCanvasShape,
    isCanvasFraming,
    type CanvasAspect,
    type CanvasSettings,
    type FrameLayout,
  } from "../composition/canvas-frame";
  import { analyzeReframe } from "../composition/auto-reframe";
  import {
    FREE_MAX_HEIGHT,
    exportFileBase,
    outputSize,
    type ExportHistoryItem,
    resolveRange,
    type ExportSettings,
  } from "../composition/export-options";
  import { waitForSavedGeneration } from "./background-generation";
  import {
    combineCompositionSource,
    splitCompositionSource,
  } from "../cloud/project-source";
  import type {
    ProjectSourceFiles,
    ProjectSummary,
  } from "../cloud/projects-api";
  import { CompositionRuntime } from "../composition/runtime";
  import type {
    CompositionDefinition,
    EditorFieldDefinition,
    EditorGroupDefinition,
    ElementOverride,
    RuntimeEditorState,
    RuntimeSnapshot,
  } from "../composition/types";
  import {
    loadTemplate,
    type TemplateId,
  } from "../compositions/template-loader";
  import {
    deriveSceneTracks,
    formatTimelineSeconds,
    type SceneTrack,
  } from "./timeline-data";
  import TiffyPanel from "./cloud/TiffyPanel.svelte";
  import MusicPanel from "./cloud/MusicPanel.svelte";
  import AssetsPanel from "./cloud/AssetsPanel.svelte";
  import { generationStore } from "../stores/generation";
  import {
    generationProgress,
    generationProgressView,
  } from "../stores/generation-progress";
  import {
    hydrateCloudAssetTokens,
    isVideoFile,
    loadAssetObjectUrl,
    uploadAsset,
    VIDEO_ACCEPT,
    VIDEO_MAX_BYTES,
    withVideoType,
  } from "../api/assets";
  import { AUDIO_ACCEPT, addTrackToLibrary, isAudioFile } from "../api/audio";
  import { AudioSync } from "../composition/audio-sync";
  import { VideoSync } from "../composition/video-sync";
  import { removeAudioTrackFromComposition } from "../composition/composition-audio";
  import {
    MAX_SELECTED_AUDIO,
    deselectAudioTrack,
    refreshMusicLibrary,
    refreshProjectAudio,
    selectAudioTrack,
    selectedAudio,
  } from "../stores/music-library";
  import type { ValidatedGeneration } from "../ai/validate-generation";
  import {
    generationAsset,
    hydrateAssetTokens,
    readLocalAsset,
    storeLocalAsset,
    type LocalAssetReference,
    type AssetIntent,
  } from "../stores/local-assets";
  import { appliesToAllImages, resolveAssetIntent } from "../ai/asset-intent";
  import { loadProjectDraft, saveProjectDraft } from "../stores/project-drafts";
  import { loadLocalProject, saveLocalProject } from "./local-project";
  import { clearDatadogUser, identifyDatadogUser } from "../datadog-rum";
  import { captureEvent, identifyAnalyticsUser } from "../posthog";
  import {
    editableElementAtPoint,
    isElementActuallyVisible,
  } from "./selection-hit-test";
  import "./styles/editor-shell.css";
  import "./styles/content-panel.css";
  import "./styles/preview-stage.css";
  import "./styles/properties-inspector.css";
  import "./styles/timeline-panel.css";
  import "./styles/editor-theme.css";
  import "./styles/editor-sleek.css";
  import "./styles/music-panel.css";
  import "./styles/credits-badge.css";
  import "./styles/home-shell.css";
  import "./styles/billing.css";
  import "./styles/prompt-templates.css";
  import "./styles/guided-start.css";
  import "./styles/out-of-credits.css";
  import "./styles/film-requests.css";
  import OutOfCreditsDialog from "./cloud/OutOfCreditsDialog.svelte";
  import FootagePanel from "../footage/FootagePanel.svelte";
  import FootageTimeline from "../footage/FootageTimeline.svelte";
  import FootageTransformBox from "../footage/FootageTransformBox.svelte";
  import FootageStart from "../footage/FootageStart.svelte";
  import FootageChat from "../footage/FootageChat.svelte";
  import FootageAskBox from "../footage/FootageAskBox.svelte";
  import {
    FREE_MODEL,
    PICKED_MODEL_KEY,
    readPickedModel,
  } from "../cloud/models";
  import FootageTopBar from "../footage/FootageTopBar.svelte";
  import FootageTransport from "../footage/FootageTransport.svelte";
  import FootageThinking from "../footage/FootageThinking.svelte";
  import { thinkingLines } from "../footage/thinking";
  import {
    addClip,
    appendClip,
    drawnCard,
    emptyEdit,
    placeCues,
    placeSegments,
    withTranscriptCaptions,
    type FootageCard,
    type FootageClip,
    type FootageEdit,
    type FootageFormat,
  } from "../footage/edit";
  import { footageFiles, readFootageEdit } from "../footage/render";
  import {
    editByInstruction,
    loadCardFilm,
    motionCardStatus,
    registerCardFilm,
    roughCut,
    seedLocalClip,
    startMotionCard,
    type InstructionFocus,
  } from "../footage/api";
  import { clipStatuses, whenClipsReady } from "../footage/clips";
  import "../footage/footage.css";
  import "../footage/footage-editor.css";
  import "../footage/footage-inspector.css";
  import "./styles/tooltips.css";
  import { installTooltips } from "./tooltips";
  import "../footage/footage-bin.css";
  import "../footage/footage-start.css";
  import PsdGenerating from "../psd/PsdGenerating.svelte";
  import PsdStart from "../psd/PsdStart.svelte";
  import {
    buildPsdProject,
    drawsPixels,
    flattenLayers,
    isPsdImport,
    layerPng,
    PSD_TO_VIDEO_CREDITS,
    type PsdDocument,
    type PsdImportProgress,
  } from "../psd/psd-import";
  import "../psd/psd-start.css";
  import SendToTeamDialog from "./cloud/SendToTeamDialog.svelte";
  import {
    fulfillmentMode,
    loadProjectFilmRequest,
    refreshFulfillmentMode,
    setFulfillmentMode,
    showFilmRequest,
  } from "../stores/film-requests";
  import {
    refreshPromptAssist,
    setPromptAssistBrand,
    setPromptAssistNotifier,
    setPromptAssistUser,
  } from "../stores/prompt-assist";
  import "./styles/discount-offer.css";
  import PromptTemplatesPanel from "./cloud/PromptTemplatesPanel.svelte";
  import GuidedStart from "./cloud/GuidedStart.svelte";
  import BriefChat from "./cloud/BriefChat.svelte";
  import { countAttachments, type BriefAspect } from "../api/prompt-assist";
  import {
    GUIDED_TOOLS,
    STORYBOARD_CREDITS,
    type GuideResult,
  } from "../onboarding/guided-tools";

  export let mode: AppMode = "cloud";

  /** Full-width pages of the cloud editor; "create" is the page at "/". */
  type HomePage = "create" | HomePageRoute;

  const SUPPORT_EMAIL = "support@motify.video";

  type TemplateCategory =
    "Product launch" | "SaaS" | "AI" | "Explainer" | "Kinetic type";

  interface TemplateCard {
    id: TemplateId;
    name: string;
    duration: string;
    summary: string;
    category: TemplateCategory;
    /** Thumbnail art: a class for its palette and three lines of lettering. */
    thumbnail: string;
    eyebrow: string;
    headline: string;
    accent: string;
    footnote: string;
  }

  type TimelineMode = "project" | "scene";

  interface MessageAttachment {
    id: string;
    /** The stored copy, so the thumbnail can be rebuilt after a reload. */
    uploadId?: string;
    name: string;
    previewUrl?: string;
    intent?: AssetIntent;
    /** A song scoring the film, or a clip, rather than an image placed in it. */
    kind?: "audio" | "video";
  }

  interface AssistantMessage {
    role: "user" | "assistant";
    text: string;
    attachments?: MessageAttachment[];
    /** What the request this reply answered was charged, in credits. */
    credits?: number;
    /** With a question from the footage editor, the answers to tap. */
    choices?: string[];
  }

  /** What a footage cut is asked for: the brief and its settings, and the pictures to use. */
  interface FootageCutOptions {
    brief: string;
    seconds: number | null;
    captionLanguage: string;
    music: boolean;
    voiceover: boolean;
    assetIds?: string[];
    /** The captions' look picked on the start page, as JSON. */
    captionLook?: string;
  }

  const unsavedDraftKey = "active";

  const textElementTags = new Set([
    "B",
    "BUTTON",
    "EM",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "P",
    "SMALL",
    "SPAN",
    "STRONG",
  ]);

  let previewRoot: HTMLDivElement;
  let previewStage: HTMLDivElement;
  let timelinePanel: HTMLElement;
  let playheadMarker: HTMLSpanElement;
  let scrubbing = false;
  let fileInput: HTMLInputElement;
  let cloudProjects: CloudProjectGallery;
  let mediaInput: HTMLInputElement;
  /** The backend's limits on what one generation can use: images and videos, and of those videos. */
  const MAX_PROMPT_IMAGES = 10;
  const MAX_PROMPT_VIDEOS = 3;
  /** Images uploaded at once when several are added together. */
  const UPLOAD_CONCURRENCY = 3;
  let stagedAssets: LocalAssetReference[] = [];
  /**
   * Assets that left the composer with a message and are still being generated
   * against. They are gone from the tray - the message carries them now - but
   * the request in flight is still built from them.
   */
  let assetsInFlight: LocalAssetReference[] | null = null;
  // Thumbnails for the attachment chips. Kept apart from assetObjectUrls, which
  // is revoked wholesale on every regeneration.
  let stagedPreviews: Record<string, string> = {};
  let uploadingMedia = false;
  let uploadProgress = 0;
  let uploadPreview: string | null = null;
  let uploadName = "";
  let runtime: CompositionRuntime | null = null;
  let runtimeUnsubscribe: (() => void) | null = null;
  /** Plays the mounted film's music in step with the timeline playhead. */
  let audioSync: AudioSync | null = null;
  let videoSync: VideoSync | null = null;
  let soundMuted = false;
  /** Songs sent with the message being generated, kept for its repair pass. */
  let audioInFlight: AudioTrack[] | null = null;
  const musicApi = new ProjectsApi();
  // The editor opens on an empty stage. A preset only enters the session when
  // the user opens one, so a first prompt is never read as an edit of it.
  let activeComposition: CompositionDefinition = createBlankComposition();
  let previewLoadSequence = 0;
  let projectStyles: HTMLStyleElement | null = null;
  let snapshot: RuntimeSnapshot = {
    time: 0,
    playing: false,
    sceneId: blankScenes[0]?.id ?? "",
  };
  let selectedSceneId = blankScenes[0]?.id ?? "";
  let selectedId = "";
  let zoom = 1;
  let fitScale = 0.5;
  /** The output canvas: the aspect ratio the film is shown and exported at. */
  let canvasState: CanvasSettings = { ...DEFAULT_CANVAS };
  /** Canvas chosen beside the initial prompt; existing videos own their size. */
  let generationAspect: CanvasAspect = DEFAULT_CANVAS.aspect;
  /** Every generation runs at the default effort; there is no picker for it. */
  const generationEffort: GenerationEffort = "medium";
  /**
   * The model a subscriber picked (Pro until they pick Free), kept between
   * visits. Without a paid plan everything runs on Free.
   */
  let pickedModel: GenerationModel = readPickedModel();
  let generationModel: GenerationModel = FREE_MODEL;
  /** Narration (text-to-speech): asked in the follow-up chat before the first generation. */
  let generationNarration = true;
  let generationVoiceNote = "";
  $: generationModel = activePlan ? pickedModel : FREE_MODEL;
  let longGeneration = false;
  // Read from the runtime on every snapshot: a smart camera moves with time.
  $: canvasView = computeCanvasView(
    runtime,
    activeComposition,
    canvasState,
    snapshot,
  );
  $: refitForCanvas(canvasView.width, canvasView.height);
  /**
   * The page shown in the center column instead of the editor. Null means
   * "the default": the editor while a video is open, the create page before.
   */
  let page: HomePageRoute | null =
    mode === "cloud"
      ? (homePageFromPath(window.location.pathname) ?? null)
      : null;
  // An old address, such as /prompts, moves to the page's own.
  if (page !== null) navigate(homePagePath(page), true);
  /** Where the My Videos page draws the project gallery. */
  let videosHost: HTMLElement | null = null;
  let profileMenuOpen = false;
  let mobileSidebarOpen = false;
  let mobileSidebarTrigger: HTMLButtonElement;
  let mobileSidebarClose: HTMLButtonElement;
  let supportEmailCopied = false;
  let profileMenu: HTMLDivElement;
  let templateQuery = "";
  /** Until the workspace answers, Recents shows placeholders, not "none". */
  let recentsLoaded = false;
  /** A /p/:id link whose project is still being fetched. */
  let openingProject =
    mode === "cloud" && /^\/p\/[^/]+\/?$/.test(window.location.pathname);
  /** The template whose code is downloading, shown as busy on its card. */
  let openingTemplate: TemplateId | null = null;
  let templateCategory: TemplateCategory | "All" = "All";
  let sidebarProjects: ProjectSummary[] = [];
  /** The Brand DNA used by the next generation. Null selection means off, and is where every video starts. */
  let brand: BrandResource | null = null;
  let brandProfiles: BrandProfileSummary[] = [];
  let selectedBrand: string | null = null;
  let localPanelOpen = false;
  let localPanelView: "presets" | "source" | "assets" = "presets";
  let localAssets: string[] = [];
  // The full layer timeline is opt-in; by default the canvas gets the room and
  // only the scenes bar sits under it.
  let timelineOpen = false;
  let sceneBarScrubbing = false;
  let exporting = false;
  let notice = "";
  let assistantDraft = "";
  let composerInput: HTMLTextAreaElement;
  let assistantMessages: AssistantMessage[] = [];
  // Directorial memory: a follow-up prompt continues this film instead of
  // restarting from a blank stage.
  let generationPlan: GenerationPlanMemory | null = null;
  // The backend's phases, by the names in stores/generation-progress. An older
  // backend reports none, and the timer below walks through them instead.
  const activityVerbs = [
    "Reading your brief",
    "Writing the film",
    "Checking the result",
  ];
  let activityVerb: string = activityVerbs[0] ?? "Reading your brief";
  let activityTimer: ReturnType<typeof setInterval> | undefined;
  $: if ($generationProgressView?.label)
    activityVerb = $generationProgressView.label;
  let editorRevision = 0;
  let currentUser: MotionlyUser | null = null;
  /** The receipt open over Billing: `/billing?receipt=<payment id>`, as receipt emails link to. */
  let receiptPaymentId: string | null = receiptFromRoute();
  let authChecked = false;
  let authDialogOpen = false;
  let authDialogMode: "signin" | "signup" = "signin";
  let promptHeldForAuth = "";
  const PENDING_ASPECT_KEY = "motionly_pending_aspect";
  let workspaceId = "";
  let activePlan: BillingPlanId | null = null;
  /** Voice-over (Kiri TTS) comes with Starter and Pro; the API refuses it otherwise too. */
  $: voiceOverAllowed =
    activeSubscription?.entitlements?.voiceOver ?? activePlan !== null;
  /** The plan as last read, for the Billing page; null before it loads. */
  let activeSubscription: WorkspaceSubscription | null = null;
  let exportWithoutWatermark = false;
  let maxExportHeight = FREE_MAX_HEIGHT;
  let promotionBanner: PromotionBannerData | null = null;
  /** The live promotion even after its corner banner is dismissed; the sidebar offer keeps using it. */
  let activePromotion: PromotionBannerData | null = null;
  /** The longest film this account can make, in seconds; null for no limit. The server enforces it too. */
  $: maxFilmSeconds = filmLimit({
    cloud: mode === "cloud",
    signedIn: Boolean(currentUser),
    planRead: activeSubscription !== null,
    entitled: activeSubscription?.entitlements?.maxFilmSeconds,
    paid: Boolean(activePlan),
  });
  /** The largest video this account can upload; the server enforces it too. Unknown until the plan is read. */
  $: maxVideoBytes =
    activeSubscription?.entitlements?.maxVideoBytes ?? VIDEO_MAX_BYTES;
  $: promotionHref = promotionBanner
    ? ((promotionBanner.ctaUrl
        ? motifySiteHref(promotionBanner.ctaUrl)
        : null) ??
      (promotionBanner.plan
        ? `${PRICING_URL}?plan=${encodeURIComponent(promotionBanner.plan.id)}`
        : null))
    : null;
  let pendingLandingPrompt = "";
  // The enhancer is rate limited per person, so it shows only to someone signed in.
  $: setPromptAssistUser(mode === "cloud" && Boolean(currentUser));
  // The enhancer writes about the brand the composer has selected, as a film would use it.
  $: setPromptAssistBrand(
    workspaceId || null,
    selectedBrand === null ? null : (brand?.id ?? undefined),
  );
  /** First-run tour for new accounts: the step it is on, or null when there is none to show. */
  let tourIndex: number | null = null;
  /** A new account's first visit; the landing prompt waits for the tour instead of running. */
  let newAccountLanding = false;
  /** Categories a new account picked before Prompt Templates; the tab opens filtered to them. */
  let templateInterests: string[] = [];
  /** Set once the account's onboarding progress is known, so a held prompt isn't run before the tour. */
  let onboardingChecked = false;
  let landingPromptStarted = false;
  // First-run flow: welcome questions, then the first video, then the celebration and a one-time plan offer.
  let welcomeOpen = false;
  /** How the welcome questions said they want to start; the home acts on it once. */
  let startIntent: WelcomeAnswers["start"] = null;
  /** What they typed on the website, waiting in the home composer, unsent. */
  let homeDraft = "";
  /** Opens the clips the paywall interrupted in the editor, free, if they choose to edit by hand. */
  let paywallManual: (() => void) | null = null;
  /** The editor's left panel, which owns uploads; the stage and window drops reuse it. */
  let footagePanel: FootagePanel | null = null;
  // The editor's side panels can be hidden for more room; the choice is remembered.
  const FOOTAGE_LAYOUT_KEY = "motify_editor_layout";
  let footagePanelHidden = false;
  let footageChatHidden = false;
  try {
    const saved = JSON.parse(localStorage.getItem(FOOTAGE_LAYOUT_KEY) ?? "{}");
    footagePanelHidden = saved.panel === false;
    footageChatHidden = saved.chat === false;
  } catch {
    // Storage blocked or unreadable: both panels show.
  }
  function setFootageLayout(which: "panel" | "chat"): void {
    if (which === "panel") footagePanelHidden = !footagePanelHidden;
    else footageChatHidden = !footageChatHidden;
    try {
      localStorage.setItem(
        FOOTAGE_LAYOUT_KEY,
        JSON.stringify({
          panel: !footagePanelHidden,
          chat: !footageChatHidden,
        }),
      );
    } catch {
      // Not remembered; still applied.
    }
  }
  function footageLayoutKey(event: KeyboardEvent): void {
    if (!footageMode || !(event.ctrlKey || event.metaKey) || event.altKey)
      return;
    if (event.key === "[") {
      event.preventDefault();
      setFootageLayout("panel");
    } else if (event.key === "]") {
      event.preventDefault();
      setFootageLayout("chat");
    }
  }

  /** Counts nested dragenter/leave so the editor's drop overlay doesn't flicker. */
  let editorDropDepth = 0;
  $: footageEmpty =
    footageMode && footageEdit !== null && footageEdit.clips.length === 0;

  const hasFiles = (event: DragEvent): boolean =>
    Array.from(event.dataTransfer?.types ?? []).includes("Files");

  function editorDragEnter(event: DragEvent): void {
    if (!footageMode || !footageEdit || !hasFiles(event)) return;
    event.preventDefault();
    editorDropDepth += 1;
  }
  function editorDragLeave(event: DragEvent): void {
    if (!hasFiles(event)) return;
    editorDropDepth = Math.max(0, editorDropDepth - 1);
  }
  function editorDrop(event: DragEvent): void {
    if (!footageMode || !footageEdit || !hasFiles(event)) return;
    event.preventDefault();
    editorDropDepth = 0;
    captureEvent("editor files dropped", {
      count: event.dataTransfer?.files.length ?? 0,
      empty: footageEdit.clips.length === 0,
    });
    void footagePanel?.addFiles(event.dataTransfer?.files ?? null);
  }
  let welcomeHeldPrompt = "";
  /** True from the welcome answers until the first video is ready. */
  let firstVideoPending = false;
  /** Where the review dialog starts: with the review, or at the offer after they have already reviewed. */
  let doneStartAt: "review" | "offer" = "review";
  /** They tried a change after the review; the plan offer comes when it is done. */
  let offerAfterRevision = false;
  let guidedStart: ReturnType<typeof GuidedStart> | undefined;
  let firstVideoDoneOpen = false;
  let onboardingProfile: OnboardingProfile = {};
  let offerPlans: BillingPlanOffer[] = [];
  let offerShownThisVisit = false;
  let offerClicked = false;
  let draftSaveTimer: ReturnType<typeof setTimeout> | undefined;
  let assetObjectUrls: string[] = [];
  let selectedEditorGroup: EditorGroupDefinition | null = null;
  type ScrubProperty =
    | "x"
    | "y"
    | "scale"
    | "rotation"
    | "fontSize"
    | "letterSpacing"
    | "lineHeight";
  let selectionDrag: {
    pointerId: number;
    mode: "move" | "scale";
    startX: number;
    startY: number;
    x: number;
    y: number;
    scale: number;
    width: number;
  } | null = null;
  // A press on the canvas becomes a move only after the pointer travels a few
  // pixels, so a plain click still just selects.
  const CANVAS_DRAG_THRESHOLD = 3;
  let pendingCanvasDrag: {
    pointerId: number;
    startX: number;
    startY: number;
    id: string;
  } | null = null;
  let suppressPreviewClick = false;
  let numberScrub: {
    pointerId: number;
    property: ScrubProperty;
    startX: number;
    start: number;
    value: number;
  } | null = null;
  let elementPromptOpen = false;
  let elementPromptDraft = "";
  let elementPromptInput: HTMLInputElement;
  // What the last send actually asked Tiffy, so Retry repeats it exactly.
  let lastSentPrompt: {
    text: string;
    prompt: string;
    aspectRatio?: CanvasAspect;
    tool?: GuidedToolRequest;
  } | null = null;
  /**
   * A message waiting in the send-to-team popup while our team makes films by
   * hand. It never opens the editor: the request goes to the team from the
   * popup, and `done` tells a guided tool whether it went, so closing the
   * popup keeps the form.
   */
  type TeamMessage = NonNullable<Parameters<typeof submitAssistant>[1]>;
  let teamSend: {
    message: TeamMessage;
    /** Sent from the composer, so its draft is cleared once it goes. */
    fromDraft: boolean;
    assets: LocalAssetReference[];
    audio: AudioTrack[];
    /** The project made for it, kept so a retry does not make another. */
    projectId?: string;
    sent?: boolean;
    done?: (sent: boolean) => void;
  } | null = null;
  let teamDialogOpen = false;

  // The open project's film request, if our team is making one. Read again
  // only when the project changes, not on every save.
  $: filmRequestProjectId =
    mode === "cloud" && currentUser
      ? (cloudProject?.id ?? (backendGenerationProjectId || null))
      : null;
  $: void loadProjectFilmRequest(filmRequestProjectId);

  let lastGenState = "";

  $: {
    if ($generationStore.isActive && lastGenState !== "RUNNING") {
      // In-progress copy belongs to the temporary run card, not the chat
      // transcript. Only a finished run earns an assistant message.
      lastGenState = "RUNNING";
    } else if (
      !$generationStore.isActive &&
      $generationStore.status === "COMPLETED" &&
      lastGenState !== "COMPLETED"
    ) {
      lastGenState = "COMPLETED";
      const completedMessage =
        $generationStore.message ||
        "Done — I updated the project and saved your changes.";
      const charged = get(lastCreditCharge);
      const reply: AssistantMessage = {
        role: "assistant",
        text: completedMessage,
        ...(charged && charged > 0 ? { credits: charged } : {}),
      };
      assistantMessages =
        assistantMessages.at(-1)?.role === "assistant"
          ? [...assistantMessages.slice(0, -1), reply]
          : [...assistantMessages, reply];
      scheduleDraftSave();
    } else if (
      $generationStore.status === "AWAITING_APPLY" &&
      lastGenState !== "AWAITING_APPLY"
    ) {
      lastGenState = "AWAITING_APPLY";
      assistantMessages = [
        ...assistantMessages,
        { role: "assistant", text: $generationStore.message },
      ];
      scheduleDraftSave();
    } else if ($generationStore.error && lastGenState !== "ERROR") {
      lastGenState = "ERROR";
      assistantMessages = [
        ...assistantMessages,
        { role: "assistant", text: "Error: " + $generationStore.error },
      ];
      scheduleDraftSave();
    }
  }
  let timelineMode: TimelineMode = "project";
  let sourceOpen = false;
  let cloudFiles: ProjectSourceFiles = { ...blankProjectFiles };
  let cloudProject: ProjectSummary | null = null;
  let localProjectName = "";
  let backendGenerationProjectId = "";
  // A /p/:id link opens straight into its video, so the editor (not the
  // create page) is shown while that project loads.
  let projectStarted =
    mode === "local" ||
    /^\/(?:p|editor)\/[^/]+\/?$/.test(window.location.pathname);
  /** Manual edits not yet saved to the cloud project. */
  let sourceDirty = false;

  $: hasEditorProject =
    mode === "local" ||
    projectStarted ||
    Boolean(cloudProject || backendGenerationProjectId);
  $: brandName =
    selectedBrand !== null && brand && brand.revision > 0
      ? brand.dna.identity.name.trim() || "Your brand"
      : null;
  $: centerPage =
    mode === "cloud" ? (page ?? (hasEditorProject ? null : "create")) : null;
  /** The open film was imported from Photoshop (src/psd). */
  $: psdProject =
    mode === "cloud" &&
    hasEditorProject &&
    isPsdImport(cloudFiles["composition.html"] ?? "");
  // The Design panel is off for films, which are raw HTML documents with no
  // editable layers. A design imported from Photoshop is made of them.
  $: showInspector = psdProject;

  // ---- footage: a video cut from the person's own clips (src/footage) ----
  /** The open project's footage edit, or null for any other film. */
  $: footageEdit =
    mode === "cloud" && hasEditorProject
      ? readFootageEdit(cloudFiles["timeline.js"] ?? "")
      : null;
  /**
   * The AI Video Editor's home stands at "/" (and /footage): the generator's
   * composer, its guided tools and its follow-up chat live at /generate.
   */
  $: editorHome =
    mode === "cloud" &&
    (centerPage === "create" || centerPage === "footage") &&
    briefPrompt === null &&
    !guideOpen;
  /** The footage tools take the right column and the timeline under the preview. */
  $: footageMode = Boolean(footageEdit) && !centerPage;
  /** Selected segment, title and caption ids; an instruction is about them. */
  let footageSelection: string[] = [];
  /** What the AI is doing, for the chat. */
  let footageActivity = "";
  let footagePast: FootageEdit[] = [];
  let footageFuture: FootageEdit[] = [];
  let footageBusy = false;
  /** The instruction the AI answered with a question; the next message is the answer to it. */
  let footageQuestion: { instruction: string; question: string } | null = null;
  /** What the AI is working on, for the thoughts shown over the video. */
  let footageWork: { mode: "cut" | "edit"; instruction: string } = {
    mode: "cut",
    instruction: "",
  };
  /** The AI asked how to cut the video before making its first cut: the answer goes back to the cut. */
  let footageCutQuestion: {
    options: FootageCutOptions;
    question: string;
  } | null = null;
  let footageProjectId: string | undefined;
  let footageMountSequence = 0;
  /** True while a footage mount is downloading its clips. */
  let footageLoading = false;
  $: footagePreparing = footageEdit
    ? footageEdit.clips.filter(
        (clip) => $clipStatuses[clip.assetId]?.status !== "ready",
      ).length
    : 0;
  $: footageOverlay = !footageMode
    ? ""
    : footageBusy
      ? `${footageActivity || "Working"}…`
      : footagePreparing > 0
        ? `Preparing ${footagePreparing === 1 ? "a clip" : `${footagePreparing} clips`}…`
        : footageLoading
          ? "Loading your clips…"
          : "";
  let footageSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let footageSaving: Promise<void> | null = null;
  $: footageClipsReady = footageEdit
    ? footageEdit.clips.filter(
        (clip) => $clipStatuses[clip.assetId]?.status === "ready",
      ).length
    : 0;
  $: footageSaveState = (
    footageSaving ? "saving" : sourceDirty ? "unsaved" : "saved"
  ) as "saved" | "saving" | "unsaved";
  /** The selection as the chat shows it. */
  $: footageSelectionChips = footageEdit
    ? footageChips(footageEdit, footageSelection)
    : [];

  interface FootageChip {
    id: string;
    kind: "clip" | "title" | "caption";
    label: string;
  }

  function footageChips(
    edit: FootageEdit,
    ids: readonly string[],
  ): FootageChip[] {
    return ids.flatMap((id): FootageChip[] => {
      const segmentIndex = edit.segments.findIndex((item) => item.id === id);
      if (segmentIndex !== -1) {
        const segment = edit.segments[segmentIndex]!;
        if (segment.card)
          return [
            {
              id,
              kind: "clip",
              label: `Card · ${segment.card.title || segment.card.big || "card"}`,
            },
          ];
        const clip = edit.clips.find(
          (item) => item.assetId === segment.assetId,
        );
        return [
          {
            id,
            kind: "clip",
            label: `Clip ${segmentIndex + 1} · ${clip?.name ?? "clip"}`,
          },
        ];
      }
      const cutaway = (edit.cutaways ?? []).find((item) => item.id === id);
      if (cutaway)
        return [
          {
            id,
            kind: "clip",
            label: `B-roll · ${edit.clips.find((item) => item.assetId === cutaway.assetId)?.name ?? "clip"}`,
          },
        ];
      const title = edit.titles.find((item) => item.id === id);
      if (title) return [{ id, kind: "title", label: title.text }];
      const cue = edit.captions.cues.find((item) => item.id === id);
      if (cue) return [{ id, kind: "caption", label: cue.text }];
      return [];
    });
  }

  /** Selected parts that an edit removed drop out of the selection. */
  function pruneFootageSelection(edit: FootageEdit): void {
    if (footageSelection.length === 0) return;
    const kept = footageChips(edit, footageSelection).map((chip) => chip.id);
    if (kept.length !== footageSelection.length) footageSelection = kept;
  }
  // An open footage project keeps its own address.
  $: if (mode === "cloud" && cloudProject && footageMode)
    keepEditorRoute(cloudProject.id);

  function keepEditorRoute(projectId: string): void {
    const editor = `/editor/${encodeURIComponent(projectId)}`;
    if (window.location.pathname === `/p/${encodeURIComponent(projectId)}`)
      window.history.replaceState({}, "", editor);
  }

  /** A click picks one part; with Ctrl, Cmd or Shift it adds or removes one. */
  function selectFootage(id: string, additive: boolean): void {
    if (!id) {
      footageSelection = [];
      return;
    }
    if (!additive) {
      footageSelection = [id];
      return;
    }
    footageSelection = footageSelection.includes(id)
      ? footageSelection.filter((item) => item !== id)
      : [...footageSelection, id];
  }

  /** What was clicked in the footage preview: a title, a caption, or the shot under it. */
  function selectFootageAt(event: MouseEvent): void {
    const edit = footageEdit;
    if (!edit) return;
    const additive = event.ctrlKey || event.metaKey || event.shiftKey;
    const target = event.target instanceof Element ? event.target : null;
    const title = target?.closest<HTMLElement>(".fx-title");
    if (title?.id.startsWith("fx-title-")) {
      selectFootage(title.id.slice("fx-title-".length), additive);
      return;
    }
    const cue = target?.closest<HTMLElement>(".fx-cue");
    if (cue?.id.startsWith("fx-cue-")) {
      const placed = placeCues(edit)[Number(cue.id.slice("fx-cue-".length))];
      if (placed) {
        selectFootage(placed.cue.id, additive);
        return;
      }
    }
    let at = 0;
    for (const segment of edit.segments) {
      const end = at + (segment.out - segment.in);
      if (snapshot.time >= at && snapshot.time < end) {
        selectFootage(segment.id, additive);
        return;
      }
      at = end;
    }
  }

  /**
   * The one selected clip under the playhead, paused: it gets move, scale and
   * rotate handles on the preview.
   */
  $: footageBoxSegment =
    footageMode &&
    footageEdit &&
    footageSelection.length === 1 &&
    !snapshot.playing
      ? (placeSegments(footageEdit).find(
          (item) =>
            item.segment.id === footageSelection[0] &&
            !item.segment.card &&
            snapshot.time >= item.start - 1e-3 &&
            snapshot.time < item.end,
        )?.segment ?? null)
      : null;

  /** Outlines of the selected parts visible in the preview, in stage coordinates. */
  let footageOutlines: Array<{
    id: string;
    left: number;
    top: number;
    width: number;
    height: number;
  }> = [];
  $: footageOutlines = computeFootageOutlines(
    footageSelection,
    snapshot.time,
    footageMode,
    editorRevision,
    fitScale,
    zoom,
    footageBoxSegment,
  );
  function computeFootageOutlines(
    selection: string[],
    ..._changed: unknown[]
  ): typeof footageOutlines {
    if (
      !footageMode ||
      !previewStage ||
      !previewRoot ||
      selection.length === 0 ||
      exporting
    )
      return [];
    const stage = previewStage.getBoundingClientRect();
    const edit = footageEdit;
    if (!edit) return [];
    const cues = placeCues(edit);
    const outlines: typeof footageOutlines = [];
    const add = (id: string, element: Element | null) => {
      if (!element) return;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden") return;
      const box = (
        element.querySelector(".fx-title-box, .fx-line") ?? element
      ).getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return;
      outlines.push({
        id,
        left: box.left - stage.left,
        top: box.top - stage.top,
        width: box.width,
        height: box.height,
      });
    };
    for (const id of selection) {
      if (edit.titles.some((title) => title.id === id))
        add(id, previewRoot.querySelector(`[id="fx-title-${id}"]`));
      cues.forEach((placed, index) => {
        if (placed.cue.id === id)
          add(id, previewRoot.querySelector(`#fx-cue-${index}`));
      });
      // A clip with its transform handles on screen needs no outline too.
      if (
        edit.segments.some((segment) => segment.id === id) &&
        id !== footageBoxSegment?.id
      )
        add(id, previewRoot.querySelector(`[id="fx-shot-${id}"]`));
    }
    return outlines;
  }

  // Another project's history never carries over.
  $: if ((cloudProject?.id ?? undefined) !== footageProjectId) {
    footageProjectId = cloudProject?.id ?? undefined;
    footagePast = [];
    footageFuture = [];
    footageSelection = [];
  }
  $: projectTitle =
    (cloudProject?.name ?? localProjectName) ||
    activeComposition.title ||
    "Untitled video";

  interface SelectionRect {
    visible: boolean;
    left: number;
    top: number;
    width: number;
    height: number;
  }

  let selectionRect: SelectionRect = {
    visible: false,
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  };

  // ---- a new version was deployed while this tab was open ----
  /**
   * Code is split into files named after their contents (the exporter, for
   * one), loaded when first needed. After a deploy, a tab opened on the old
   * build asks for files that no longer exist, and Vite reports it with
   * `vite:preloadError`. The page then reloads onto the new version, but only
   * once nothing is left to save; until then the person is told why.
   */
  const RELOADED_FOR_UPDATE_KEY = "motify:reloaded-for-update";
  let newVersionDeployed = false;
  function handleStaleBuild(): void {
    if (newVersionDeployed) return;
    let lastReload = 0;
    try {
      lastReload = Number(sessionStorage.getItem(RELOADED_FOR_UPDATE_KEY)) || 0;
    } catch {
      // Storage may be blocked; reloading once more is still right.
    }
    // A reload a moment ago did not help: say so rather than reload in a loop.
    if (Date.now() - lastReload < 60_000) {
      showNotice(
        "Part of Motify could not load. Refresh the page; your work is saved.",
        10000,
      );
      return;
    }
    newVersionDeployed = true;
    showNotice(
      "Motify was just updated. Reloading to the new version as soon as your work is saved…",
      10000,
    );
  }
  $: if (
    newVersionDeployed &&
    !sourceDirty &&
    !footageSaving &&
    !footageSaveTimer &&
    !exporting
  ) {
    try {
      sessionStorage.setItem(RELOADED_FOR_UPDATE_KEY, String(Date.now()));
    } catch {
      // The reload still goes ahead.
    }
    window.location.reload();
  }

  onMount(() => installTooltips());

  onMount(() => {
    window.addEventListener("vite:preloadError", handleStaleBuild);
    const url = new URL(window.location.href);
    templateInterests = mode === "cloud" ? takeInterests(localStorage) : [];
    const storedAspect = sessionStorage.getItem(PENDING_ASPECT_KEY);
    if (isCanvasAspect(storedAspect)) generationAspect = storedAspect;
    const promptFromUrl =
      mode === "cloud" ? (url.searchParams.get("prompt")?.trim() ?? "") : "";
    pendingLandingPrompt =
      mode === "cloud"
        ? promptFromUrl ||
          sessionStorage.getItem("motionly_pending_prompt") ||
          ""
        : "";
    // A brand-new account (Google sign-up lands here flagged by the API) is
    // taken to Brand DNA first; the held prompt waits for the end of the tour.
    if (mode === "cloud" && isNewAccountLanding(url.searchParams)) {
      newAccountLanding = true;
      url.searchParams.delete("newAccount");
      window.history.replaceState({}, "", url);
    }
    if (pendingLandingPrompt) {
      sessionStorage.setItem("motionly_pending_prompt", pendingLandingPrompt);
      sessionStorage.setItem(PENDING_ASPECT_KEY, generationAspect);
      url.searchParams.delete("prompt");
      window.history.replaceState({}, "", url);
    }
    if (mode === "cloud") {
      void refreshPromotionBanner();
      void currentMotionlyUser().then((user) => {
        currentUser = user;
        authChecked = true;
        if (user) {
          identifyDatadogUser(user);
          identifyAnalyticsUser(user);
          void startOnboarding();
          void refreshCredits();
          void refreshActivePlan();
          void loadBrand();
          // A paid plan skips the team's queue: its films go to the AI.
          void refreshFulfillmentMode();
        }
        // A prompt carried over from motionly.site is what the visitor came
        // for, so a guest is asked to make an account right away.
        else {
          if (pendingLandingPrompt) openAuthDialog("signup");
          // A receipt link from an email: sign in, then the receipt opens.
          else if (receiptPaymentId) openAuthDialog("signin");
        }
      });
    }
    mountComposition(activeComposition);
    void restoreStartupProject().finally(() => {
      if (mode === "cloud") void runLandingPrompt();
    });
    const restoreRouteProject = () => syncRouteFromHistory();
    // Brand DNA and plans are managed on their own pages, usually in another
    // tab; coming back picks up a changed brand or a plan just paid for.
    const refreshBrandOnReturn = () => {
      if (document.visibilityState !== "visible" || !currentUser) return;
      void loadBrand();
      void refreshActivePlan();
      void refreshCredits();
      void refreshPromotionBanner();
      void refreshFulfillmentMode();
      void refreshPromptAssist();
    };
    if (mode === "cloud") {
      // Whether our team or the AI makes films right now.
      void refreshFulfillmentMode();
      // Whether this API offers the prompt enhancer.
      void refreshPromptAssist();
      setPromptAssistNotifier((message) => showNotice(message, 5000));
      // Fetch the generation pipeline once the page is idle, so the first
      // prompt rarely waits for it.
      const warm = () => void loadGenerationPipeline();
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(warm);
      } else {
        setTimeout(warm, 1500);
      }
      window.addEventListener("popstate", restoreRouteProject);
      document.addEventListener("visibilitychange", refreshBrandOnReturn);
    }
    let playbackFrame = 0;
    const syncPlaybackUi = () => {
      if (runtime) {
        snapshot = runtime.snapshot;
        if (timelineMode === "project") selectedSceneId = snapshot.sceneId;
        const playheadPosition = `${timelinePlayheadPosition()}%`;
        timelinePanel?.style.setProperty(
          "--playhead-position",
          playheadPosition,
        );
        if (playheadMarker) playheadMarker.style.left = playheadPosition;
      }
      playbackFrame = requestAnimationFrame(syncPlaybackUi);
    };
    playbackFrame = requestAnimationFrame(syncPlaybackUi);
    const observer = new ResizeObserver(() => {
      fitPreview();
      updateSelectionRect();
    });
    observer.observe(previewStage);
    fitPreview();
    updateSelectionRect();
    if (mode === "cloud") {
      activityTimer = setInterval(() => {
        if (!$generationStore.isActive || $generationProgress?.phase) return;
        const currentIndex = activityVerbs.indexOf(activityVerb);
        const nextIndex = Math.min(currentIndex + 1, activityVerbs.length - 1);
        activityVerb = activityVerbs[nextIndex] ?? "Checking the result";
      }, 15_000);
    }
    return () => {
      window.removeEventListener("vite:preloadError", handleStaleBuild);
      runtimeUnsubscribe?.();
      audioSync?.dispose();
      videoSync?.dispose();
      cancelAnimationFrame(playbackFrame);
      if (activityTimer) clearInterval(activityTimer);
      if (draftSaveTimer) clearTimeout(draftSaveTimer);
      if (backdropTimer) clearTimeout(backdropTimer);
      if (reframeTimer) clearTimeout(reframeTimer);
      reframeAbort?.abort();
      window.removeEventListener("pointermove", updateSelectionDrag);
      window.removeEventListener("pointerup", endSelectionDrag);
      window.removeEventListener("pointermove", watchCanvasDrag);
      window.removeEventListener("pointerup", cancelCanvasDrag);
      window.removeEventListener("popstate", restoreRouteProject);
      document.removeEventListener("visibilitychange", refreshBrandOnReturn);
      observer.disconnect();
      runtime?.destroy();
      assetObjectUrls.forEach((url) => URL.revokeObjectURL(url));
      projectStyles?.remove();
    };
  });

  /** A film made at a size none of the aspects is: it can be shown at that size. */
  $: hasOriginalCanvas = !canvasAspectForSize(
    activeComposition.width,
    activeComposition.height,
  );

  function canvasFromState(
    state?: Partial<RuntimeEditorState>,
  ): CanvasSettings | undefined {
    const saved = state?.canvas;
    if (!saved || !isCanvasShape(saved.aspect)) return undefined;
    return {
      aspect: saved.aspect,
      framing: isCanvasFraming(saved.framing)
        ? saved.framing
        : DEFAULT_CANVAS.framing,
    };
  }

  function mountComposition(
    composition: CompositionDefinition,
    editorState?: Partial<RuntimeEditorState>,
  ): void {
    // Any new mount ends a version opened only for export.
    versionPreview = null;
    const previousSelectedId = selectedId;
    runtimeUnsubscribe?.();
    audioSync?.dispose();
    videoSync?.dispose();
    runtime?.destroy();
    activeComposition = composition;
    selectedId = "";
    selectedEditorGroup = null;
    selectedSceneId = composition.scenes[0]?.id ?? "";
    runtime = new CompositionRuntime(composition, previewRoot, {
      canvas:
        canvasFromState(editorState) ??
        authoredCanvas(composition.width, composition.height),
    });
    audioSync = new AudioSync(previewRoot);
    audioSync.muted = soundMuted;
    videoSync = new VideoSync(previewRoot);
    runtime.importEditorState(editorState);
    if (previousSelectedId && runtime.elements.has(previousSelectedId)) {
      selectedId = previousSelectedId;
      refreshSelectedEditorGroup();
    }
    runtimeUnsubscribe = runtime.subscribe((value) => {
      snapshot = value;
      const nextCanvas = runtime?.canvas;
      if (
        nextCanvas &&
        (nextCanvas.aspect !== canvasState.aspect ||
          nextCanvas.framing !== canvasState.framing)
      )
        canvasState = nextCanvas;
      // An export steps the playhead frame by frame; it must stay silent.
      // An export places each clip itself, frame by frame.
      if (!exporting) {
        audioSync?.sync(value);
        videoSync?.sync(value);
      }
      // In scene mode the user has opened one beat to edit it. Following the
      // playhead there would swap the track list out from under a click.
      if (timelineMode === "project") selectedSceneId = value.sceneId;
      updateSelectionRect();
    });
    fitPreview();
    editorRevision += 1;
    // Whatever was just mounted is what the project holds.
    sourceDirty = false;
  }

  function scheduleDraftSave(): void {
    if (typeof localStorage === "undefined") return;
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => {
      if (!runtime) return;
      const projectDraftKey =
        cloudProject?.id || backendGenerationProjectId || unsavedDraftKey;
      saveProjectDraft(projectDraftKey, {
        version: 1,
        updatedAt: Date.now(),
        files: { ...cloudFiles },
        messages: assistantMessages.filter(
          (message) =>
            !/^(Composing|Shaping|Animating|Polishing|Rendering)/.test(
              message.text,
            ),
        ),
        assets: stagedAssets,
        plan: generationPlan ?? undefined,
        editorState: runtime.exportEditorState(),
        metadata: {
          title: activeComposition.title,
          duration: activeComposition.duration,
          scenes: activeComposition.scenes,
        },
        baseRevision: cloudProject?.revision,
      });
      if (localProjectName) {
        void saveLocalProject(cloudFiles).catch((error: unknown) => {
          showNotice(
            error instanceof Error
              ? error.message
              : "Could not save the local Motify project.",
            10000,
          );
        });
      }
    }, 180);
  }

  async function restoreStartupProject(): Promise<void> {
    if (mode === "cloud" && projectIdFromRoute()) return;
    if (mode !== "local") return;
    try {
      const local = await loadLocalProject();
      if (local) {
        localProjectName = local.name;
        localAssets = local.assets ?? [];
        cloudFiles = { ...local.files };
        const composition = createDynamicComposition(
          combineCompositionSource(local.files),
          local.files["timeline.js"],
          local.metadata,
        );
        mountComposition(composition);
        showNotice(`Opened local project ${local.name}.`);
        return;
      }
    } catch (error) {
      showNotice(
        error instanceof Error
          ? error.message
          : "Could not open the local Motify project.",
        10000,
      );
    }
  }

  function projectIdFromRoute(): string | null {
    const match = /^\/(?:p|editor)\/([^/]+)\/?$/.exec(window.location.pathname);
    return match ? decodeURIComponent(match[1] ?? "") : null;
  }

  /** A footage edit opens in its own editor, at /editor/:id; any other film at /p/:id. */
  function setProjectRoute(
    projectId: string,
    replace = false,
    editor = Boolean(readFootageEdit(cloudFiles["timeline.js"] ?? "")),
  ): void {
    const pathname = `/${editor ? "editor" : "p"}/${encodeURIComponent(projectId)}`;
    if (window.location.pathname === pathname) return;
    window.history[replace ? "replaceState" : "pushState"]({}, "", pathname);
  }

  function clearProjectRoute(): void {
    navigate("/");
  }

  function navigate(pathname: string, replace = false): void {
    if (window.location.pathname === pathname) return;
    window.history[replace ? "replaceState" : "pushState"]({}, "", pathname);
  }

  function receiptFromRoute(): string | null {
    const routed = homePageFromPath(window.location.pathname);
    const receipt = new URLSearchParams(window.location.search).get("receipt");
    if (!receipt || (routed !== "billing" && routed !== "settings"))
      return null;
    // Receipt links used to open over Settings; they now open on Billing.
    if (routed === "settings") {
      window.history.replaceState(
        {},
        "",
        `/billing?receipt=${encodeURIComponent(receipt)}`,
      );
    }
    return receipt;
  }

  function openReceipt(paymentId: string): void {
    receiptPaymentId = paymentId;
    const url = new URL(window.location.href);
    url.searchParams.set("receipt", paymentId);
    window.history.pushState({}, "", url);
  }

  function closeReceipt(): void {
    receiptPaymentId = null;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("receipt")) return;
    url.searchParams.delete("receipt");
    window.history.replaceState({}, "", url);
  }

  /** Back and forward: show whatever the URL now names. */
  function syncRouteFromHistory(): void {
    receiptPaymentId = receiptFromRoute();
    const routed = homePageFromPath(window.location.pathname);
    if (routed !== undefined) {
      if (hasEditorProject && !$generationStore.isActive) closeProject();
      page = routed;
    }
    void restoreProjectFromRoute();
  }

  async function restoreProjectFromRoute(): Promise<void> {
    const projectId = projectIdFromRoute();
    if (!projectId) {
      if (cloudProject) closeProject();
      return;
    }
    if (!cloudProjects || cloudProject?.id === projectId) {
      openingProject = false;
      return;
    }
    openingProject = true;
    try {
      await cloudProjects.openProjectById(projectId);
    } finally {
      openingProject = false;
    }
  }

  /** Unloads the open video and returns the editor to its empty state. */
  function closeProject(): void {
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    resetAssistantSession();
    projectStarted = false;
    page = null;
    cloudProject = null;
    localProjectName = "";
    backendGenerationProjectId = "";
    selectedBrand = null;
    void loadBrand();
    generationAspect = DEFAULT_CANVAS.aspect;
    cloudFiles = { ...blankProjectFiles };
    cloudProjects?.startUnsaved(cloudFiles);
    timelineMode = "project";
    timelineOpen = false;
    sourceOpen = false;
    generationStore.set({
      isActive: false,
      status: "IDLE",
      stage: "IDLE",
      progress: 0,
      message: "",
    });
    mountComposition(createBlankComposition());
  }

  /**
   * The chat's back button. Edits made by hand are saved first, so leaving a
   * video never drops them; Tiffy's edits are already saved by the backend.
   */
  async function returnHome(): Promise<void> {
    if ($generationStore.isActive) return;
    if (sourceDirty && cloudProject) await saveSource();
    closeProject();
    clearProjectRoute();
  }

  const templateCategories: readonly TemplateCategory[] = [
    "Product launch",
    "SaaS",
    "AI",
    "Explainer",
    "Kinetic type",
  ];

  const templates: readonly TemplateCard[] = [
    {
      id: "claude",
      name: "Claude Calorie & Climax",
      duration: "0:24",
      summary: "Build, macro zoom & climax",
      category: "AI",
      thumbnail: "claude-thumbnail",
      eyebrow: "RESEARCH / REASON / CREATE",
      headline: "CLAUDE",
      accent: "THINKS.",
      footnote: "PROMPT · ARTIFACT · ACTION",
    },
    {
      id: "motify",
      name: "Motify Launch Film",
      duration: "0:52",
      summary: "Product story and showcase",
      category: "Product launch",
      thumbnail: "promo-thumbnail",
      eyebrow: "CODE-FIRST MOTION",
      headline: "MOTIFY",
      accent: "LAUNCH.",
      footnote: "PROMPT · EDIT · EXPORT",
    },
    {
      id: "kiri-tts",
      name: "KiriTTS SaaS Ad",
      duration: "0:28",
      summary: "5 acts, Claude-grade camera",
      category: "SaaS",
      thumbnail: "kiritts-thumbnail",
      eyebrow: "UNIFIED AI VOICE",
      headline: "KIRI",
      accent: "TTS.",
      footnote: "TTS · STT · CLONING · API",
    },
    {
      id: "apple-notes",
      name: "Apple Notes",
      duration: "0:24",
      summary: "2.5D expansive camera",
      category: "Product launch",
      thumbnail: "apple-notes-thumbnail",
      eyebrow: "EXPANSIVE CAMERA",
      headline: "APPLE",
      accent: "NOTES.",
      footnote: "GLASS · ECOSYSTEM · PENCIL",
    },
    {
      id: "tessera",
      name: "Tessera",
      duration: "0:20",
      summary: "Transformation, no UI shell",
      category: "Explainer",
      thumbnail: "tessera-thumbnail",
      eyebrow: "DATA CONTRACT",
      headline: "ONE",
      accent: "SHAPE.",
      footnote: "CORRIDOR · GATE · CONTRACT",
    },
    {
      id: "relay",
      name: "Relay",
      duration: "0:26",
      summary: "Review and handoff",
      category: "SaaS",
      thumbnail: "relay-thumbnail",
      eyebrow: "REVIEW AND HANDOFF",
      headline: "PASS",
      accent: "IT ON.",
      footnote: "26 SECOND PRODUCT FILM",
    },
    {
      id: "recoup",
      name: "Recoup",
      duration: "0:26",
      summary: "Liquid glass, 3D camera",
      category: "SaaS",
      thumbnail: "recoup-thumbnail",
      eyebrow: "FAILED PAYMENT RECOVERY",
      headline: "WIN IT",
      accent: "BACK.",
      footnote: "LIQUID GLASS · 3D CAMERA",
    },
    {
      id: "motionly-promo",
      name: "Motionly Promo",
      duration: "0:20",
      summary: "HTML/CSS + GSAP",
      category: "Kinetic type",
      thumbnail: "promo-thumbnail",
      eyebrow: "KINETIC PRODUCT FILM",
      headline: "MAKE IT",
      accent: "MOVE.",
      footnote: "EDITORIAL · SAAS · GSAP",
    },
  ];

  $: visibleTemplates = templates.filter((template) => {
    const query = templateQuery.trim().toLowerCase();
    return (
      (templateCategory === "All" || template.category === templateCategory) &&
      (!query ||
        `${template.name} ${template.summary} ${template.category}`
          .toLowerCase()
          .includes(query))
    );
  });

  /**
   * Fetches a template's code the first time it is opened, then mounts it as
   * an unsaved video.
   */
  async function openTemplate(template: TemplateCard): Promise<void> {
    if (openingTemplate) return;
    openingTemplate = template.id;
    let loaded: Awaited<ReturnType<typeof loadTemplate>>;
    try {
      loaded = await loadTemplate(template.id);
    } catch {
      showNotice(`${template.name} could not be opened. Try again.`);
      return;
    } finally {
      openingTemplate = null;
    }
    previewLoadSequence += 1;
    resetAssistantSession();
    cloudProject = null;
    backendGenerationProjectId = "";
    clearProjectRoute();
    cloudFiles = { ...loaded.files };
    cloudProjects?.startUnsaved(cloudFiles);
    mountComposition(loaded.composition);
    page = null;
    captureEvent("preset loaded", {
      preset_name: template.id.replace(/-/g, "_"),
    });
    showNotice(`${template.name} template opened.`);
  }

  async function mountSavedProject(
    project: ProjectSummary,
    files: ProjectSourceFiles,
  ): Promise<void> {
    previewLoadSequence += 1;
    resetAssistantSession();
    const draft = loadProjectDraft(project.id);
    if (draft) {
      assistantMessages = draft.messages.map((message) => ({ ...message }));
      generationPlan = draft.plan ?? null;
      void restoreMessagePreviews();
    }
    projectStyles?.remove();
    projectStyles = null;
    const hydrated = await hydrateCloudAssetTokens(
      combineCompositionSource(files),
    );
    // Only what was attached and not yet sent goes back in the composer.
    // Images already sent stay on their messages; they are not sent again.
    stagedAssets = (draft?.assets ?? []).map((asset) => ({ ...asset }));
    assetObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    assetObjectUrls = hydrated.objectUrls;
    mountComposition(
      createDynamicComposition(hydrated.source, files["timeline.js"], {
        id: project.id,
        title: project.name,
        width: project.width,
        height: project.height,
        fps: project.fps,
        duration: project.duration,
        scenes: project.scenes,
      }),
      draft?.baseRevision === project.revision ? draft.editorState : undefined,
    );
    // A Photoshop design's layers animate in, so its first frame is nearly
    // empty: it opens on the finished design, where every layer can be seen
    // and clicked. Play starts it from the beginning.
    if (isPsdImport(files["composition.html"] ?? ""))
      runtime?.seek(Math.max(0, project.duration - 1 / project.fps));
  }

  function fitPreview(): void {
    if (!previewStage) return;
    const width = Math.max(1, previewStage.clientWidth - 40);
    const height = Math.max(1, previewStage.clientHeight - 40);
    fitScale = Math.min(width / canvasView.width, height / canvasView.height);
    zoom = 1;
  }

  function computeCanvasView(
    mounted: CompositionRuntime | null,
    composition: CompositionDefinition,
    settings: CanvasSettings,
    ..._changed: unknown[]
  ): {
    width: number;
    height: number;
    /** The size the film's root is mounted at, before it is placed. */
    film: { width: number; height: number };
    layout: FrameLayout;
  } {
    if (mounted) {
      return {
        ...mounted.canvasDimensions,
        film: mounted.mountedSize,
        layout: mounted.frame,
      };
    }
    const { width, height } = canvasSize(
      composition.width,
      composition.height,
      settings.aspect,
    );
    return {
      width,
      height,
      film: { width: composition.width, height: composition.height },
      layout: frameLayout(
        composition.width,
        composition.height,
        width,
        height,
        settings.framing,
      ),
    };
  }

  /**
   * Each My Videos card shows a still of its saved film. Once a cloud
   * project's design settles, one is drawn in idle time from a hidden copy of
   * the film and sent once per revision, so a new generation refreshes its
   * card and opening a project saved before stills existed gives it one.
   */
  const THUMBNAIL_SETTLE_MS = 2_500;
  let thumbnailTimer: ReturnType<typeof setTimeout> | undefined;
  /** The revision this tab last pictured, or tried to, per project. */
  const thumbnailAttempts = new Map<string, number>();

  $: scheduleThumbnail(
    cloudProject,
    editorRevision,
    sourceDirty,
    $generationStore.isActive,
  );

  function thumbnailWanted(project: ProjectSummary | null): boolean {
    return Boolean(
      project &&
      project.thumbnailRevision !== project.revision &&
      thumbnailAttempts.get(project.id) !== project.revision,
    );
  }

  function scheduleThumbnail(
    project: ProjectSummary | null,
    ..._changed: unknown[]
  ): void {
    clearTimeout(thumbnailTimer);
    if (!thumbnailWanted(project)) return;
    thumbnailTimer = setTimeout(() => {
      if (typeof window.requestIdleCallback === "function")
        window.requestIdleCallback(() => void saveProjectThumbnail(), {
          timeout: 5_000,
        });
      else void saveProjectThumbnail();
    }, THUMBNAIL_SETTLE_MS);
  }

  async function saveProjectThumbnail(): Promise<void> {
    const project = cloudProject;
    // Unsaved edits mean the mounted film is not the saved one; a generation
    // or an export is about to replace it or needs the tab.
    if (!project || !runtime || sourceDirty || exporting) return;
    // A version opened for export is not the project's film.
    if (versionPreview !== null) return;
    if ($generationStore.isActive || !thumbnailWanted(project)) return;
    thumbnailAttempts.set(project.id, project.revision);
    try {
      const image = await captureThumbnail(activeComposition);
      const saved = await new ProjectsApi().uploadProjectThumbnail(
        project.id,
        project.revision,
        image,
      );
      cloudProjects?.showThumbnail(project.id, saved.revision, image);
    } catch {
      // The card keeps its lettered cover; the next revision tries again.
    }
  }

  /**
   * A film fitted into a canvas of another shape sits on a blurred, enlarged
   * copy of itself. The copy is a rasterized frame, which costs a DOM
   * snapshot, so it follows the playhead at a few frames a second while
   * playing and catches up right away when paused.
   */
  let backdropCanvas: HTMLCanvasElement | undefined;
  let backdropTimer: ReturnType<typeof setTimeout> | undefined;
  let backdropBusy = false;
  let backdropPending = false;
  let backdropDrawnAt = 0;
  const BACKDROP_PLAYING_INTERVAL_MS = 900;
  const BACKDROP_RESOLUTION = 1 / 10;

  // Smart framing may not cover the canvas either, e.g. on a wide shot.
  $: showBackdrop =
    !canvasView.layout.identity && canvasState.framing !== "fill";
  $: if (showBackdrop) scheduleBackdrop(snapshot, editorRevision, canvasView);

  function scheduleBackdrop(..._changed: unknown[]): void {
    if (backdropTimer) return;
    const wait = snapshot.playing
      ? Math.max(
          0,
          BACKDROP_PLAYING_INTERVAL_MS - (performance.now() - backdropDrawnAt),
        )
      : 60;
    backdropTimer = setTimeout(() => {
      backdropTimer = undefined;
      void drawBackdrop();
    }, wait);
  }

  async function drawBackdrop(): Promise<void> {
    // An export steps the playhead itself; the backdrop catches up after.
    if (!runtime || !backdropCanvas || !showBackdrop || exporting) return;
    if (backdropBusy) {
      backdropPending = true;
      return;
    }
    backdropBusy = true;
    try {
      // The backdrop copies the live view; it must not stop a playing clip to seek it.
      const frame = await renderAuthoredFrame(runtime, BACKDROP_RESOLUTION, {
        seekVideos: false,
      });
      const target = backdropCanvas;
      const context = target?.getContext("2d");
      if (!target || !context) return;
      target.width = Math.max(
        2,
        Math.round(canvasView.width * BACKDROP_RESOLUTION),
      );
      target.height = Math.max(
        2,
        Math.round(canvasView.height * BACKDROP_RESOLUTION),
      );
      drawCover(context, frame, target.width, target.height);
      backdropDrawnAt = performance.now();
    } catch {
      // A frame that cannot be rasterized keeps the last backdrop.
    } finally {
      backdropBusy = false;
      if (backdropPending) {
        backdropPending = false;
        scheduleBackdrop();
      }
    }
  }

  let fittedCanvas = "";

  /** Refits only when the canvas changes size, not on every camera move. */
  function refitForCanvas(canvasWidth: number, canvasHeight: number): void {
    const key = `${canvasWidth}x${canvasHeight}`;
    if (key === fittedCanvas || canvasWidth <= 0 || canvasHeight <= 0) return;
    fittedCanvas = key;
    fitPreview();
  }

  /**
   * Smart framing's camera path is measured on a hidden copy of the film. It
   * is remeasured, after a pause, whenever the film, its edits or the canvas
   * shape change; the previous path keeps steering the preview meanwhile.
   */
  let reframeAbort: AbortController | undefined;
  let reframeTimer: ReturnType<typeof setTimeout> | undefined;
  let reframing: Promise<void> | null = null;
  let reframeKey = "";
  const REFRAME_DEBOUNCE_MS = 500;

  /** The canvas is another shape than the film, which does not adapt itself. */
  $: canvasReshapes =
    !activeComposition.adaptive &&
    (canvasView.width !== activeComposition.width ||
      canvasView.height !== activeComposition.height);
  $: wantsReframe =
    Boolean(runtime) && canvasState.framing === "smart" && canvasReshapes;
  // Read through `snapshot`: setting a track emits, the runtime object stays.
  $: framingPending = wantsReframe && !(snapshot && runtime?.hasReframeTrack);
  $: scheduleReframe(wantsReframe, runtime, canvasState.aspect, editorRevision);

  function scheduleReframe(wanted: boolean, ..._changed: unknown[]): void {
    const key = wanted
      ? `${activeComposition.id}:${canvasState.aspect}:${editorRevision}`
      : "";
    if (key === reframeKey) return;
    reframeKey = key;
    if (reframeTimer) clearTimeout(reframeTimer);
    reframeAbort?.abort();
    reframing = null;
    if (!wanted) return;
    reframeTimer = setTimeout(() => {
      reframeTimer = undefined;
      void runReframe();
    }, REFRAME_DEBOUNCE_MS);
  }

  function runReframe(): Promise<void> {
    const mounted = runtime;
    if (!mounted) return Promise.resolve();
    const abort = new AbortController();
    reframeAbort = abort;
    const job = analyzeReframe({
      definition: activeComposition,
      editorState: mounted.exportEditorState(),
      canvas: mounted.canvasDimensions,
      signal: abort.signal,
    })
      .then((track) => {
        // Only for the film and canvas it was measured on.
        if (abort.signal.aborted || runtime !== mounted) return;
        mounted.setReframeTrack(track);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        console.warn("Smart framing could not measure this film.", error);
      })
      .finally(() => {
        if (reframing === job) reframing = null;
      });
    reframing = job;
    return job;
  }

  /** An export must not start on the fallback framing while a path is due. */
  async function ensureReframe(): Promise<void> {
    if (!wantsReframe || !runtime || runtime.hasReframeTrack) return;
    if (reframeTimer) {
      clearTimeout(reframeTimer);
      reframeTimer = undefined;
      await runReframe();
      return;
    }
    await (reframing ?? runReframe());
  }

  /** The canvas a "Re-layout with AI" request is rebuilding the film for. */
  let relayoutTarget: { width: number; height: number } | null = null;

  /**
   * Films are authored at fixed pixel positions, so another aspect can only
   * be fitted or cropped. This asks Tiffy to rebuild the layout for the chosen
   * canvas and save the film at that size; afterwards the canvas is the film.
   */
  async function relayoutForCanvas(): Promise<void> {
    if (!runtime || $generationStore.isActive || canvasView.layout.identity)
      return;
    const { width, height } = canvasView;
    const aspect = canvasState.aspect;
    const orientation =
      width === height ? "square" : width > height ? "landscape" : "vertical";
    relayoutTarget = { width, height };
    try {
      await submitAssistant(new SubmitEvent("submit"), {
        text: `Re-layout for ${aspect}`,
        prompt: [
          `Re-lay out this film for a ${width}x${height} (${aspect}, ${orientation}) canvas, and save it with width ${width} and height ${height}.`,
          `Keep every scene, line of copy, image, colour, timing, transition and the overall story exactly as they are. Only change layout: reposition and resize elements, re-stack side-by-side groups vertically where they no longer fit, and adjust camera moves and any coordinates in the timeline so each beat is composed for the new frame.`,
          `Nothing may be cropped or fall outside the frame, and text must stay readable at the new width.`,
        ].join("\n\n"),
      });
    } finally {
      relayoutTarget = null;
    }
  }

  function setCanvasSettings(settings: Partial<CanvasSettings>): void {
    if (!runtime) return;
    // An adaptive film lays itself out for its canvas when it is built, so a
    // new shape is a rebuild at that size, not a transform.
    if (
      activeComposition.adaptive &&
      settings.aspect &&
      settings.aspect !== runtime.canvas.aspect
    ) {
      const time = runtime.time;
      const wasPlaying = runtime.snapshot.playing;
      mountComposition(activeComposition, {
        ...runtime.exportEditorState(),
        canvas: { ...runtime.canvas, ...settings },
      });
      runtime?.seek(time);
      if (wasPlaying) runtime?.play();
      return;
    }
    runtime.setCanvas(settings);
    // The selection box is measured against the old layout.
    void tick().then(updateSelectionRect);
  }

  /** A row of a Photoshop design's Layers list. */
  interface DesignLayerRow {
    id: string;
    label: string;
    depth: number;
    kind: "image" | "text" | "group";
    /** The layer's own picture, for an image. */
    thumb: string;
    hidden: boolean;
  }

  /**
   * The design's layers, top first and nested as in Photoshop's Layers panel,
   * read from the mounted film so they match what is on the canvas. Picking a
   * layer here selects it even when another layer covers it on the canvas.
   */
  function readDesignLayers(
    mounted: CompositionRuntime | null | undefined,
    revision: number,
  ): DesignLayerRow[] {
    void revision;
    const scene = previewRoot?.querySelector("[data-scene]");
    if (!mounted || !scene) return [];
    const rows: DesignLayerRow[] = [];
    const walk = (parent: Element, depth: number): void => {
      const layers = Array.from(parent.children).filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement &&
          Boolean(child.dataset["motionlyId"]) &&
          mounted.elements.get(child.dataset["motionlyId"]!) === child,
      );
      for (const layer of layers.reverse()) {
        const id = layer.dataset["motionlyId"]!;
        const kind =
          layer instanceof HTMLImageElement
            ? "image"
            : layer.tagName === "DIV"
              ? "group"
              : "text";
        rows.push({
          id,
          label: layer.dataset["editLabel"] ?? id,
          depth,
          kind,
          thumb:
            layer instanceof HTMLImageElement
              ? layer.currentSrc || layer.src
              : "",
          hidden: layer.hidden || Boolean(mounted.getOverride(id).hidden),
        });
        if (kind === "group") walk(layer, depth + 1);
      }
    };
    walk(scene, 0);
    return rows;
  }

  $: designLayers = showInspector
    ? readDesignLayers(runtime, editorRevision)
    : [];

  /** The outline of the layer under the pointer in the Layers list. */
  let hoverLayerRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null = null;

  function hoverLayer(id: string | null): void {
    const element = id ? runtime?.elements.get(id) : undefined;
    if (
      !element ||
      !previewRoot ||
      !isElementActuallyVisible(element, previewRoot)
    ) {
      hoverLayerRect = null;
      return;
    }
    const rootRect = previewRoot.getBoundingClientRect();
    const scale = rootRect.width / canvasView.film.width;
    const rect = element.getBoundingClientRect();
    hoverLayerRect =
      scale > 0 && rect.width > 0 && rect.height > 0
        ? {
            left: (rect.left - rootRect.left) / scale,
            top: (rect.top - rootRect.top) / scale,
            width: rect.width / scale,
            height: rect.height / scale,
          }
        : null;
  }

  function pickDesignLayer(id: string): void {
    hoverLayerRect = null;
    selectElement(id);
    previewStage?.focus();
  }

  function updateSelectionRect(): void {
    if (!runtime || !selectedId || !previewRoot) {
      selectionRect = { visible: false, left: 0, top: 0, width: 0, height: 0 };
      return;
    }
    const element = runtime.elements.get(selectedId);
    if (!element) {
      selectionRect = { visible: false, left: 0, top: 0, width: 0, height: 0 };
      return;
    }
    if (!isElementActuallyVisible(element, previewRoot)) {
      selectionRect = { visible: false, left: 0, top: 0, width: 0, height: 0 };
      return;
    }
    const rootRect = previewRoot.getBoundingClientRect();
    const textTarget = selectedTextTarget();
    const boundsElement = textTarget ?? element;
    let elRect = boundsElement.getBoundingClientRect();
    // Text often owns a generous CSS line box. A DOM Range follows the
    // rendered words so the outline reflects what the user actually clicked.
    if (textTarget?.textContent?.trim()) {
      const range = document.createRange();
      range.selectNodeContents(textTarget);
      if (typeof range.getBoundingClientRect === "function") {
        const textRect = range.getBoundingClientRect();
        if (textRect.width > 0 && textRect.height > 0) elRect = textRect;
      }
    }
    const scale = rootRect.width / canvasView.film.width;
    if (scale <= 0 || elRect.width <= 0 || elRect.height <= 0) {
      selectionRect = { visible: false, left: 0, top: 0, width: 0, height: 0 };
      return;
    }
    selectionRect = {
      visible: true,
      left: (elRect.left - rootRect.left) / scale,
      top: (elRect.top - rootRect.top) / scale,
      width: elRect.width / scale,
      height: elRect.height / scale,
    };
  }

  async function togglePlayback(): Promise<void> {
    if (!runtime) return;
    if (snapshot.playing) {
      runtime.pause();
      return;
    }
    // Start the media unlock before yielding so the browser still associates
    // AudioContext.resume() and audio.play() with this exact Play click.
    const unlock = audioSync?.unlock({ time: snapshot.time, playing: true });
    runtime.play();
    await unlock;
  }

  function toggleSound(): void {
    soundMuted = !soundMuted;
    if (audioSync) audioSync.muted = soundMuted;
  }

  // Picks the layer the user actually pointed at. The topmost painted element
  // wins; its nearest registered ancestor is the answer. Structural film roots,
  // camera worlds, and scene wrappers are skipped so a click lands on the actual
  // subject. Full-bleed images and giant type remain selectable.
  function editableIdAtPoint(event: MouseEvent): string {
    if (!runtime || !previewRoot) return "";
    return (
      editableElementAtPoint({
        root: previewRoot,
        elements: runtime.elements,
        clientX: event.clientX,
        clientY: event.clientY,
      })?.dataset["motionlyId"] ?? ""
    );
  }

  function selectFromPreview(event: MouseEvent): void {
    if (footageMode) {
      selectFootageAt(event);
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest(".me-selection-overlay")
    ) {
      return;
    }
    // The click that ends a canvas drag must not reselect what lies beneath.
    if (suppressPreviewClick) {
      suppressPreviewClick = false;
      return;
    }
    const hitId = editableIdAtPoint(event);
    if (!hitId) {
      selectElement("");
      return;
    }
    selectElement(hitId);
  }

  function selectElement(id: string): void {
    if (id !== selectedId) {
      elementPromptOpen = false;
      elementPromptDraft = "";
    }
    if (!id) {
      selectedId = "";
      selectedEditorGroup = null;
      updateSelectionRect();
      return;
    }
    timelineMode = "scene";
    selectedSceneId = snapshot.sceneId;
    selectedId = id;
    refreshSelectedEditorGroup();
    updateSelectionRect();
  }

  /**
   * Pressing any editable layer arms a move. Selection outlines stay visual
   * only (a full-rect hit target would block smaller layers), so dragging
   * starts from the same hit test a click uses.
   */
  function pressPreview(event: PointerEvent): void {
    if (event.button !== 0 || !runtime || footageMode) return;
    if (
      event.target instanceof Element &&
      event.target.closest(".me-selection-overlay")
    ) {
      return;
    }
    const hitId = editableIdAtPoint(event);
    if (!hitId) return;
    pendingCanvasDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      id: hitId,
    };
    window.addEventListener("pointermove", watchCanvasDrag);
    window.addEventListener("pointerup", cancelCanvasDrag);
  }

  function watchCanvasDrag(event: PointerEvent): void {
    const pending = pendingCanvasDrag;
    if (!pending || event.pointerId !== pending.pointerId) return;
    const distance = Math.hypot(
      event.clientX - pending.startX,
      event.clientY - pending.startY,
    );
    if (distance < CANVAS_DRAG_THRESHOLD) return;
    cancelCanvasDrag();
    if (pending.id !== selectedId) selectElement(pending.id);
    if (!selectedEditorGroup?.allowTransform) return;
    suppressPreviewClick = true;
    startSelectionDrag(
      pending.pointerId,
      pending.startX,
      pending.startY,
      "move",
    );
    updateSelectionDrag(event);
  }

  function cancelCanvasDrag(): void {
    pendingCanvasDrag = null;
    window.removeEventListener("pointermove", watchCanvasDrag);
    window.removeEventListener("pointerup", cancelCanvasDrag);
  }

  function handlePreviewKey(event: KeyboardEvent): void {
    // Typing in the element prompt bubbles here; it is not a canvas command.
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
    }
    if (event.key === "Escape") {
      selectElement("");
      return;
    }
    const nudge: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = nudge[event.key];
    if (!direction || !runtime || !selectedId) return;
    if (!selectedEditorGroup?.allowTransform) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const current = currentOverride();
    const patch: ElementOverride = {
      x: (current.x ?? 0) + direction[0] * step,
      y: (current.y ?? 0) + direction[1] * step,
    };
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function refreshSelectedEditorGroup(): void {
    const element = selectedId ? runtime?.elements.get(selectedId) : undefined;
    selectedEditorGroup = element ? readEditorGroup(selectedId, element) : null;
  }

  function beginSelectionDrag(
    event: PointerEvent,
    mode: "move" | "scale",
  ): void {
    if (!runtime || !selectedId || !selectedEditorGroup?.allowTransform) return;
    event.preventDefault();
    event.stopPropagation();
    startSelectionDrag(event.pointerId, event.clientX, event.clientY, mode);
  }

  function startSelectionDrag(
    pointerId: number,
    startX: number,
    startY: number,
    mode: "move" | "scale",
  ): void {
    const current = currentOverride();
    selectionDrag = {
      pointerId,
      mode,
      startX,
      startY,
      x: current.x ?? 0,
      y: current.y ?? 0,
      scale: current.scale ?? 1,
      width: Math.max(1, selectionRect.width),
    };
    window.addEventListener("pointermove", updateSelectionDrag);
    window.addEventListener("pointerup", endSelectionDrag, { once: true });
  }

  function updateSelectionDrag(event: PointerEvent): void {
    if (
      !selectionDrag ||
      event.pointerId !== selectionDrag.pointerId ||
      !runtime ||
      !selectedId
    ) {
      return;
    }
    const rootRect = previewRoot.getBoundingClientRect();
    const previewScale = rootRect.width / canvasView.film.width || 1;
    const dx = (event.clientX - selectionDrag.startX) / previewScale;
    const dy = (event.clientY - selectionDrag.startY) / previewScale;
    const patch: ElementOverride =
      selectionDrag.mode === "move"
        ? {
            x: Math.round(selectionDrag.x + dx),
            y: Math.round(selectionDrag.y + dy),
          }
        : {
            scale: Math.max(
              0.05,
              selectionDrag.scale * (1 + (dx + dy) / (2 * selectionDrag.width)),
            ),
          };
    runtime.setOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
  }

  function endSelectionDrag(event: PointerEvent): void {
    if (!selectionDrag || event.pointerId !== selectionDrag.pointerId) return;
    window.removeEventListener("pointermove", updateSelectionDrag);
    if (runtime && selectedId) {
      persistSourceOverride(selectedId, runtime.getOverride(selectedId));
    }
    selectionDrag = null;
    scheduleDraftSave();
    // A release off the stage never produces the click that would clear this.
    if (suppressPreviewClick) {
      setTimeout(() => {
        suppressPreviewClick = false;
      }, 0);
    }
  }

  const SCRUB_FIELDS: Record<
    ScrubProperty,
    { step: number; fallback: number; min?: number }
  > = {
    x: { step: 1, fallback: 0 },
    y: { step: 1, fallback: 0 },
    scale: { step: 0.01, fallback: 1, min: 0.05 },
    rotation: { step: 1, fallback: 0 },
    fontSize: { step: 1, fallback: 16, min: 1 },
    letterSpacing: { step: 0.1, fallback: 0 },
    lineHeight: { step: 1, fallback: 16, min: 1 },
  };

  function scrubStartValue(property: ScrubProperty): number {
    const fallback = SCRUB_FIELDS[property].fallback;
    if (
      property === "fontSize" ||
      property === "letterSpacing" ||
      property === "lineHeight"
    ) {
      return numericStyleValue(property, fallback);
    }
    return currentOverride()[property] ?? fallback;
  }

  /**
   * Drag a field's label left or right to change its value, like the number
   * fields in Figma or After Effects. Shift moves 10x faster, Alt 10x finer.
   */
  function beginNumberScrub(
    event: PointerEvent,
    property: ScrubProperty,
  ): void {
    if (event.button !== 0 || !runtime || !selectedId) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    const start = scrubStartValue(property);
    numberScrub = {
      pointerId: event.pointerId,
      property,
      startX: event.clientX,
      start,
      value: start,
    };
  }

  function moveNumberScrub(event: PointerEvent): void {
    if (!numberScrub || event.pointerId !== numberScrub.pointerId) return;
    if (!runtime || !selectedId) return;
    const { step, min } = SCRUB_FIELDS[numberScrub.property];
    const factor = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
    const raw =
      numberScrub.start + (event.clientX - numberScrub.startX) * step * factor;
    const precision = step < 1 || factor < 1 ? 100 : 1;
    const value = Math.max(
      min ?? -Infinity,
      Math.round(raw * precision) / precision,
    );
    if (value === numberScrub.value) return;
    numberScrub.value = value;
    runtime.setOverride(selectedId, {
      [numberScrub.property]: value,
    } as ElementOverride);
    editorRevision += 1;
    updateSelectionRect();
  }

  function endNumberScrub(event: PointerEvent): void {
    if (!numberScrub || event.pointerId !== numberScrub.pointerId) return;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture?.(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
    const { property, value, start } = numberScrub;
    numberScrub = null;
    if (!runtime || !selectedId || value === start) return;
    persistSourceOverride(selectedId, {
      [property]: value,
    } as ElementOverride);
    scheduleDraftSave();
  }

  /** Svelte action: makes a field label a horizontal scrubber. */
  function scrubber(node: HTMLElement, property: ScrubProperty) {
    let current = property;
    const down = (event: PointerEvent) => beginNumberScrub(event, current);
    node.classList.add("me-scrub-handle");
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", moveNumberScrub);
    node.addEventListener("pointerup", endNumberScrub);
    node.addEventListener("pointercancel", endNumberScrub);
    return {
      update(next: ScrubProperty) {
        current = next;
      },
      destroy() {
        node.removeEventListener("pointerdown", down);
        node.removeEventListener("pointermove", moveNumberScrub);
        node.removeEventListener("pointerup", endNumberScrub);
        node.removeEventListener("pointercancel", endNumberScrub);
      },
    };
  }

  function scrubTimeFromPointer(event: PointerEvent): number {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
    return (
      currentTimelineStart +
      Math.max(0, Math.min(1, ratio)) * currentTimelineDuration
    );
  }

  function startScrub(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture?.(event.pointerId);
    scrubbing = true;
    runtime?.pause();
    runtime?.seek(scrubTimeFromPointer(event));
    updateSelectionRect();
  }

  function moveScrub(event: PointerEvent): void {
    if (!scrubbing) return;
    runtime?.seek(scrubTimeFromPointer(event));
    updateSelectionRect();
  }

  function endScrub(event: PointerEvent): void {
    if (!scrubbing) return;
    scrubbing = false;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture?.(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
  }

  function scrubKeydown(event: KeyboardEvent): void {
    const frame = 1 / activeComposition.fps;
    const step = event.shiftKey ? frame * 10 : frame;
    const min = currentTimelineStart;
    const max = currentTimelineStart + currentTimelineDuration - frame;
    const moves: Record<string, number> = {
      ArrowLeft: snapshot.time - step,
      ArrowRight: snapshot.time + step,
      Home: min,
      End: max,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    runtime?.pause();
    runtime?.seek(Math.max(min, Math.min(max, next)));
    updateSelectionRect();
  }

  function selectedScene() {
    return (
      activeComposition.scenes.find((scene) => scene.id === selectedSceneId) ??
      activeComposition.scenes[0]
    );
  }

  function sceneTrackList(
    scene: CompositionDefinition["scenes"][number] | undefined,
    _revision: number,
  ): readonly SceneTrack[] {
    if (!scene) return [];
    return deriveSceneTracks(scene, runtime?.elements, runtime?.timeline);
  }

  function buildTimelineTicks(
    start: number,
    duration: number,
    mode: TimelineMode,
  ): number[] {
    const step = mode === "project" ? 5 : duration > 6 ? 2 : 1;
    const values = Array.from(
      { length: Math.floor(duration / step) + 1 },
      (_, index) => start + index * step,
    );
    if (values.at(-1) !== start + duration) values.push(start + duration);
    return values;
  }

  $: void ensureStagedPreviews(stagedAssets);

  // The ruler, the clips, the scrubber, and the playhead must all read one
  // window. These are plain reactive values, not zero-argument helpers, so the
  // template actually re-renders when the window changes.
  $: activeScene =
    activeComposition.scenes.find((scene) => scene.id === selectedSceneId) ??
    activeComposition.scenes[0];
  $: currentTimelineStart =
    timelineMode === "project" ? 0 : (activeScene?.start ?? 0);
  $: currentTimelineDuration =
    timelineMode === "project"
      ? activeComposition.duration
      : (activeScene?.duration ?? activeComposition.duration);
  $: timelineTickValues = buildTimelineTicks(
    currentTimelineStart,
    currentTimelineDuration,
    timelineMode,
  );
  $: sceneTracks = sceneTrackList(activeScene, editorRevision);

  function timelinePlayheadPosition(): number {
    const start = currentTimelineStart;
    const duration = currentTimelineDuration;
    return Math.max(
      0,
      Math.min(100, ((snapshot.time - start) / duration) * 100),
    );
  }

  function enterScene(scene: CompositionDefinition["scenes"][number]): void {
    const arrivalOffset = scene.id === "brand" ? 0.2 : 1.15;
    const visibleFrame = Math.min(
      scene.start + scene.duration - 1 / activeComposition.fps,
      scene.start + arrivalOffset,
    );
    timelineMode = "scene";
    selectedSceneId = scene.id;
    selectedId = "";
    selectedEditorGroup = null;
    runtime?.seek(visibleFrame);
  }

  function showProjectTimeline(): void {
    timelineMode = "project";
    selectedId = "";
    selectedEditorGroup = null;
  }

  // Track spans are master-timeline seconds, so a lane position is simply the
  // offset into the visible window. Clips are clipped to that window instead of
  // overflowing the lane when a layer animates across a scene boundary.
  function trackLeft(
    track: SceneTrack,
    start: number,
    duration: number,
  ): number {
    const visibleStart = Math.max(track.start, start);
    return Math.max(
      0,
      Math.min(100, ((visibleStart - start) / duration) * 100),
    );
  }

  function trackWidth(
    track: SceneTrack,
    start: number,
    duration: number,
  ): number {
    const visible =
      Math.min(track.end, start + duration) - Math.max(track.start, start);
    return Math.max(
      0.8,
      Math.min(
        100 - trackLeft(track, start, duration),
        (visible / duration) * 100,
      ),
    );
  }

  function sceneLeft(scene: CompositionDefinition["scenes"][number]): number {
    return (scene.start / activeComposition.duration) * 100;
  }

  function sceneWidth(scene: CompositionDefinition["scenes"][number]): number {
    return (scene.duration / activeComposition.duration) * 100;
  }

  // Scenes overlap during handoffs, so each pill runs from its own start to the
  // next scene's start. That keeps pills tiled and aligned with the playhead.
  function sceneBarLeft(
    scene: CompositionDefinition["scenes"][number],
  ): number {
    return (scene.start / activeComposition.duration) * 100;
  }

  function sceneBarWidth(index: number): number {
    const scenes = activeComposition.scenes;
    const scene = scenes[index];
    if (!scene) return 0;
    const end = scenes[index + 1]?.start ?? activeComposition.duration;
    return Math.max(
      0,
      ((end - scene.start) / activeComposition.duration) * 100,
    );
  }

  $: sceneBarProgress = Math.max(
    0,
    Math.min(100, (snapshot.time / activeComposition.duration) * 100),
  );

  function seekToScene(scene: CompositionDefinition["scenes"][number]): void {
    selectedSceneId = scene.id;
    runtime?.seek(scene.start);
    updateSelectionRect();
  }

  function sceneBarTime(event: PointerEvent): number {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
    return Math.max(0, Math.min(1, ratio)) * activeComposition.duration;
  }

  function startSceneBarScrub(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    sceneBarScrubbing = true;
    runtime?.pause();
    runtime?.seek(sceneBarTime(event));
    updateSelectionRect();
  }

  function moveSceneBarScrub(event: PointerEvent): void {
    if (!sceneBarScrubbing) return;
    runtime?.seek(sceneBarTime(event));
    updateSelectionRect();
  }

  function endSceneBarScrub(event: PointerEvent): void {
    if (!sceneBarScrubbing) return;
    sceneBarScrubbing = false;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture?.(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
  }

  function sceneBarKeydown(event: KeyboardEvent): void {
    const frame = 1 / activeComposition.fps;
    const step = event.shiftKey ? frame * 10 : frame;
    const max = activeComposition.duration - frame;
    const moves: Record<string, number> = {
      ArrowLeft: snapshot.time - step,
      ArrowRight: snapshot.time + step,
      Home: 0,
      End: max,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    runtime?.pause();
    runtime?.seek(Math.max(0, Math.min(max, next)));
    updateSelectionRect();
  }

  function selectTrack(track: SceneTrack): void {
    const scene = selectedScene();
    if (!runtime || !scene || !runtime.elements.has(track.id)) {
      showNotice(
        `The ${track.label} layer is not registered in this composition.`,
      );
      return;
    }
    // track.start/end are master-timeline seconds; only move the playhead when
    // it is outside the clip, and keep it inside the scene the user is editing.
    if (snapshot.time < track.start || snapshot.time >= track.end) {
      const previewOffset = Math.min(
        0.15,
        Math.max(0, (track.end - track.start) / 3),
      );
      const sceneEnd = scene.start + scene.duration - 1 / activeComposition.fps;
      const target = Math.min(
        track.end - 1 / activeComposition.fps,
        track.start + previewOffset,
      );
      runtime.seek(
        Math.max(scene.start, Math.min(sceneEnd, Math.max(0, target))),
      );
    }
    selectedId = track.id;
    refreshSelectedEditorGroup();
    updateSelectionRect();
  }

  function selectedTrack(): SceneTrack | undefined {
    if (!selectedId) return undefined;
    return activeComposition.scenes
      .flatMap((scene) => scene.tracks ?? [])
      .find((track) => track.id === selectedId);
  }

  function currentOverride(_revision = editorRevision): ElementOverride {
    void _revision;
    return selectedId && runtime ? runtime.getOverride(selectedId) : {};
  }

  function selectedTextTarget(): HTMLElement | null {
    if (!runtime || !selectedId) return null;
    const element = runtime.elements.get(selectedId);
    if (!element) return null;
    const declaredTarget = selectedEditorGroup
      ? editorGroupTextTarget(selectedEditorGroup)
      : null;
    if (declaredTarget) return declaredTarget;
    if (
      element.dataset["motionlySplitUnit"] ||
      element.querySelector(".motionly-text-motion-layer, .motionly-split-item")
    ) {
      return element;
    }
    if (textElementTags.has(element.tagName)) return element;
    const innerTextTags = element.querySelectorAll<HTMLElement>(
      "h1, h2, h3, h4, h5, h6, p, .editorial-thought",
    );
    if (innerTextTags.length === 1 && innerTextTags[0]) return innerTextTags[0];
    if (
      !element.querySelector(
        "div, section, article, table, ul, ol, img, svg",
      ) &&
      Boolean(element.textContent?.trim())
    ) {
      return element;
    }
    return selectedTrack()?.kind === "Text" ? element : null;
  }

  function isTextEditable(): boolean {
    return selectedTextTarget() !== null;
  }

  function editableTextValue(): string {
    if (!runtime || !selectedId) return "";
    const override = currentOverride().text;
    if (override !== undefined) return override;
    return (runtime.elements.get(selectedId)?.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isSvgSelected(): boolean {
    if (!runtime || !selectedId) return false;
    return runtime.elements.get(selectedId) instanceof SVGElement;
  }

  type ColorProperty = "color" | "backgroundColor" | "fill" | "stroke";

  function normalizedColor(value: string, fallback: string): string {
    const hex = /^#([\da-f]{6})$/i.exec(value.trim());
    if (hex) return `#${hex[1]}`;
    const rgb = /^rgba?\(\s*(\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?\s*\)$/i.exec(
      value,
    );
    if (!rgb || (rgb[4] !== undefined && Number(rgb[4]) === 0)) return fallback;
    return `#${[rgb[1], rgb[2], rgb[3]]
      .map((channel) => Number(channel).toString(16).padStart(2, "0"))
      .join("")}`;
  }

  function colorValue(
    property: ColorProperty,
    fallback: string,
    _revision = editorRevision,
  ): string {
    void _revision;
    const override = currentOverride(_revision)[property];
    if (typeof override === "string")
      return normalizedColor(override, fallback);
    const element =
      property === "color"
        ? selectedTextTarget()
        : selectedId
          ? runtime?.elements.get(selectedId)
          : undefined;
    if (!element) return fallback;
    const style = getComputedStyle(element);
    return normalizedColor(style[property], fallback);
  }

  function isBackgroundTransparent(_revision = editorRevision): boolean {
    void _revision;
    if (!runtime || !selectedId) return true;
    const override = currentOverride(_revision).backgroundColor;
    if (override === "transparent") return true;
    if (typeof override === "string" && override.trim()) {
      return (
        override.trim() === "transparent" ||
        override.trim() === "rgba(0, 0, 0, 0)"
      );
    }
    const element = selectedId ? runtime.elements.get(selectedId) : undefined;
    if (!element) return true;
    const bg = getComputedStyle(element).backgroundColor;
    if (!bg || bg === "transparent") return true;
    const rgb = /^rgba?\(\s*(\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?\s*\)$/i.exec(
      bg,
    );
    return Boolean(rgb && rgb[4] !== undefined && Number(rgb[4]) === 0);
  }

  function effectiveBackgroundColorHex(_revision = editorRevision): string {
    void _revision;
    const override = currentOverride(_revision).backgroundColor;
    if (override && override !== "transparent") {
      return normalizedColor(override, "#17191c");
    }
    const element = selectedId ? runtime?.elements.get(selectedId) : undefined;
    if (!element) return "#17191c";
    const bg = getComputedStyle(element).backgroundColor;
    return normalizedColor(bg, "#17191c");
  }

  function addBackground(): void {
    if (!runtime || !selectedId) return;
    const patch: ElementOverride = {
      backgroundColor: "#17191c",
      borderRadius: numericStyleValue("borderRadius", 8) || 8,
    };
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function clearBackground(): void {
    if (!runtime || !selectedId) return;
    const patch: ElementOverride = { backgroundColor: "transparent" };
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function numericStyleValue(
    property: "fontSize" | "borderRadius" | "letterSpacing" | "lineHeight",
    fallback: number,
    _revision = editorRevision,
  ): number {
    void _revision;
    const override = currentOverride(_revision)[property];
    if (typeof override === "number") return override;
    const element =
      property === "borderRadius"
        ? selectedId
          ? runtime?.elements.get(selectedId)
          : undefined
        : selectedTextTarget();
    if (!element) return fallback;
    const parsed = Number.parseFloat(getComputedStyle(element)[property]);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function stringStyleValue(
    property: "fontFamily" | "fontWeight" | "fontStyle" | "textAlign",
    fallback: string,
  ): string {
    const override = currentOverride()[property];
    if (typeof override === "string" && override.trim()) return override;
    const element = selectedTextTarget();
    if (!element) return fallback;
    return getComputedStyle(element)[property] || fallback;
  }

  function setNumber(property: keyof ElementOverride, event: Event): void {
    if (!runtime || !selectedId) return;
    const patch = {
      [property]: Number((event.currentTarget as HTMLInputElement).value),
    } as ElementOverride;
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function setString(property: keyof ElementOverride, event: Event): void {
    if (!runtime || !selectedId) return;
    const patch = {
      [property]: (event.currentTarget as HTMLInputElement | HTMLSelectElement)
        .value,
    } as ElementOverride;
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function setText(event: Event): void {
    if (!runtime || !selectedId) return;
    const patch = { text: (event.currentTarget as HTMLInputElement).value };
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function setColor(property: ColorProperty, event: Event): void {
    if (!runtime || !selectedId) return;
    const patch = {
      [property]: (event.currentTarget as HTMLInputElement).value,
    } as ElementOverride;
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function toggleSelectedLayer(): void {
    if (!runtime || !selectedId) return;
    const patch = { hidden: !currentOverride().hidden };
    runtime.setOverride(selectedId, patch);
    persistSourceOverride(selectedId, patch);
    editorRevision += 1;
    updateSelectionRect();
    scheduleDraftSave();
  }

  function editorFieldInputValue(field: EditorFieldDefinition): string {
    void editorRevision;
    const value = editorFieldValue(field);
    if (field.type === "color") return normalizedColor(value, "#111318");
    if (field.type === "number" || field.type === "range") {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? String(parsed) : "0";
    }
    return value;
  }

  function writeEditorFieldToSource(
    fieldId: string,
    value: string | boolean,
  ): void {
    if (!selectedId) return;
    const documentSource = new DOMParser().parseFromString(
      cloudFiles["composition.html"],
      "text/html",
    );
    const template = documentSource.querySelector("template");
    const scope: ParentNode = template?.content ?? documentSource;
    const groupElement = Array.from(
      scope.querySelectorAll<HTMLElement>("[data-edit]"),
    ).find((element) => element.dataset["edit"] === selectedId);
    if (!groupElement) return;
    const sourceField = readEditorGroup(selectedId, groupElement).fields.find(
      (candidate) => candidate.id === fieldId,
    );
    if (!sourceField) return;
    applyEditorField(sourceField, value);
    cloudFiles = {
      ...cloudFiles,
      "composition.html":
        template?.outerHTML ?? documentSource.body.innerHTML.trim(),
    };
    cloudProjects?.setFiles(cloudFiles);
    scheduleDraftSave();
    if (cloudProject) scheduleSourceSave();
    else sourceDirty = true;
  }

  function changeEditorField(field: EditorFieldDefinition, event: Event): void {
    const input = event.currentTarget as HTMLInputElement | HTMLSelectElement;
    const value =
      input instanceof HTMLInputElement && input.type === "checkbox"
        ? input.checked
        : input.value;
    applyEditorField(field, value);
    writeEditorFieldToSource(field.id, value);
    editorRevision += 1;
    updateSelectionRect();
  }

  async function replaceEditorImage(
    field: EditorFieldDefinition,
    event: Event,
  ): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    uploadingMedia = true;
    uploadProgress = 0;
    beginUploadPreview(file, file.name);
    try {
      const reference = await storeLocalAsset(file, file.name);
      if (workspaceId) {
        reference.uploadId = await uploadAsset(
          workspaceId,
          file,
          (percentage) => (uploadProgress = percentage),
        );
        reference.token = `motify-asset://${reference.uploadId}`;
      }
      stagedAssets = [...stagedAssets, reference];
      const objectUrl = URL.createObjectURL(file);
      assetObjectUrls.push(objectUrl);
      applyEditorField(field, objectUrl);
      writeEditorFieldToSource(field.id, reference.token);
      editorRevision += 1;
      updateSelectionRect();
      showNotice(`${file.name} replaced and saved locally.`);
    } finally {
      uploadingMedia = false;
      uploadProgress = 0;
      clearUploadPreview();
      input.value = "";
      scheduleDraftSave();
    }
  }

  function timecode(time: number): string {
    const minutes = Math.floor(time / 60);
    const seconds = time - minutes * 60;
    return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
  }

  // The tour shows over the home pages; it waits while a video is open.
  $: tourStep = tourIndex === null ? null : (TOUR_STEPS[tourIndex] ?? null);
  $: tourActive = Boolean(tourStep && currentUser && !hasEditorProject);
  $: if (tourActive && tourStep) {
    captureEvent("onboarding tour step viewed", { step: tourStep.id });
    // Each step needs its own page on screen before its target can be found.
    if (centerPage !== tourStep.page) openPage(tourStep.page);
  }

  /** Where a new or returning account stands: the welcome questions, the first video, or the tour from where it left off. */
  async function startOnboarding(): Promise<void> {
    try {
      if (newAccountLanding) {
        await startWelcome();
        newAccountLanding = false;
        openWelcome();
        return;
      }
      const progress = await fetchOnboarding();
      onboardingProfile = progress.profile;
      // Accounts saved on the old first step, Brand DNA, finish it there.
      if (progress.completedAt === null && progress.step === "brand") {
        window.location.replace(BRAND_ROUTE);
        return;
      }
      if (progress.completedAt === null) {
        if (progress.step === FIRST_RUN_STEPS.welcome) {
          openWelcome();
          return;
        }
        if (awaitingFirstVideo(progress.step)) {
          firstVideoPending = true;
          // They dropped out before the video finished: open its form again.
          void resumeFirstVideo(progress.profile.goal);
          return;
        }
        if (progress.step === FIRST_RUN_STEPS.firstVideoDone) {
          void openFirstVideoDone();
          return;
        }
      }
      tourIndex = resumeIndex(progress);
    } catch {
      // Onboarding is a nicety: the editor works without it.
    } finally {
      onboardingChecked = true;
      void runLandingPrompt();
    }
  }

  function moveTour(by: number): void {
    if (tourIndex === null) return;
    tourIndex = Math.max(0, tourIndex + by);
    const step = TOUR_STEPS[tourIndex];
    if (step) void updateOnboarding({ step: step.id }).catch(() => undefined);
  }

  function endTour(skipped: boolean): void {
    if (tourIndex === null) return;
    captureEvent(
      skipped ? "onboarding tour skipped" : "onboarding tour completed",
      { step: TOUR_STEPS[tourIndex]?.id ?? "" },
    );
    tourIndex = null;
    void updateOnboarding({ completed: true }).catch(() => undefined);
    releaseHeldPrompt();
  }

  function openWelcome(): void {
    welcomeHeldPrompt =
      pendingLandingPrompt ||
      sessionStorage.getItem("motionly_pending_prompt") ||
      "";
    welcomeOpen = true;
    captureEvent("onboarding tour step viewed", {
      step: FIRST_RUN_STEPS.welcome,
    });
  }

  /**
   * They answered the questions: save them and open the AI Video Editor on
   * the kind of video they came to make. A prompt they brought from the
   * landing page is a motion graphic, planned in the follow-up chat.
   */
  async function finishWelcome(answers: WelcomeAnswers): Promise<void> {
    welcomeOpen = false;
    const held = welcomeHeldPrompt;
    const profile = welcomeProfile(answers);
    // Known now, not when the save returns: the home page greets them with it.
    onboardingProfile = { ...onboardingProfile, ...profile };
    welcomeHeldPrompt = "";
    captureEvent("onboarding profile answered", {
      source: answers.source ?? "",
      role: answers.role ?? "",
      video_type: answers.videoType,
      used_landing_prompt: Boolean(held),
    });
    void updateOnboarding({ profile, completed: true })
      .then((state) => {
        onboardingProfile = state.profile;
      })
      .catch(() => undefined);
    pendingLandingPrompt = "";
    sessionStorage.removeItem("motionly_pending_prompt");
    sessionStorage.removeItem(PENDING_ASPECT_KEY);
    if (held) {
      // What they typed on the website waits in the home composer; nothing is spent for them.
      homeDraft = held;
      openPage("create");
      return;
    }
    // The home acts on how they said they want to start: pick files, open an empty editor, or show recipes.
    startIntent = answers.start;
    captureEvent("onboarding start chosen", { start: answers.start ?? "" });
    openPage("create");
  }

  /** Brings a returning account back to the first video's form, as it was when they answered the questions. */
  async function resumeFirstVideo(
    goal: OnboardingProfile["goal"],
  ): Promise<void> {
    const tool = goal ? goalById(goal)?.tool : undefined;
    if (!tool) return;
    captureEvent("first video resumed", { goal: goal ?? "" });
    openPage("generate");
    await tick();
    await tick();
    await guidedStart?.startWith(tool);
  }

  function skipWelcome(): void {
    captureEvent("onboarding welcome skipped");
    welcomeOpen = false;
    welcomeHeldPrompt = "";
    void updateOnboarding({ completed: true }).catch(() => undefined);
    void runLandingPrompt();
  }

  /**
   * Called when a generation finishes. The first one after the welcome questions
   * earns the review; one they ran to change it afterwards brings the plan offer.
   */
  function handleFirstVideoFinished(durationMs: number): void {
    // A reply with no project behind it (a question back) is not a finished video yet.
    if (!hasEditorProject) return;
    if (offerAfterRevision) {
      offerAfterRevision = false;
      void openFirstVideoDone("offer");
      return;
    }
    if (!firstVideoPending) return;
    firstVideoPending = false;
    captureEvent("first generation completed", { duration_ms: durationMs });
    void updateOnboarding({ step: FIRST_RUN_STEPS.firstVideoDone }).catch(
      () => undefined,
    );
    void openFirstVideoDone();
  }

  /** Opens the review, or the plan offer alone once they have already reviewed the video. */
  async function openFirstVideoDone(
    startAt?: "review" | "offer",
  ): Promise<void> {
    doneStartAt =
      startAt ?? (onboardingProfile.firstVideoRating ? "offer" : "review");
    offerPlans = planOfferDue(onboardingProfile, activePlan)
      ? await fetchAvailablePlans().catch(() => [])
      : [];
    firstVideoDoneOpen = true;
  }

  function closeFirstVideoDone(): void {
    firstVideoDoneOpen = false;
    if (offerShownThisVisit && !offerClicked) {
      captureEvent("plan offer dismissed");
    }
    void updateOnboarding({ completed: true }).catch(() => undefined);
  }

  function rateFirstVideo(rating: OnboardingRating): void {
    captureEvent("first video reviewed", { rating });
    void updateOnboarding({ profile: { firstVideoRating: rating } })
      .then((state) => {
        onboardingProfile = state.profile;
      })
      .catch(() => undefined);
  }

  /** They picked a change to try: it goes in Tiffy's composer, and the plan offer follows once it is done. */
  function reviseFirstVideo(idea: string): void {
    firstVideoDoneOpen = false;
    offerAfterRevision = true;
    captureEvent("first video revision started", { idea });
    void updateOnboarding({ completed: true }).catch(() => undefined);
    assistantDraft = idea;
    void tick().then(() => {
      resizeComposer();
      composerInput?.focus();
    });
  }

  /** Recorded the first time the offer is on screen, so it is never shown twice. */
  function recordOfferShown(): void {
    offerShownThisVisit = true;
    captureEvent("plan offer shown", { plans: offerPlans.length });
    void updateOnboarding({ planOfferShown: true })
      .then((state) => {
        onboardingProfile = state.profile;
      })
      .catch(() => undefined);
  }

  function recordOfferClicked(planId: string): void {
    offerClicked = true;
    captureEvent("plan offer clicked", { plan: planId });
  }

  /** The landing-page prompt that waited for onboarding goes into the composer, unsent. */
  function releaseHeldPrompt(): void {
    const held =
      pendingLandingPrompt ||
      sessionStorage.getItem("motionly_pending_prompt") ||
      "";
    if (!held) return;
    pendingLandingPrompt = "";
    sessionStorage.removeItem("motionly_pending_prompt");
    sessionStorage.removeItem(PENDING_ASPECT_KEY);
    homeDraft = held;
    openPage("create");
  }

  async function replayTour(): Promise<void> {
    try {
      await updateOnboarding({ reset: true });
      await updateOnboarding({ step: "prompts" });
    } catch {
      // The tour still replays for this visit.
    }
    tourIndex = 0;
  }

  function openPage(next: HomePage): void {
    profileMenuOpen = false;
    mobileSidebarOpen = false;
    // With no video open the create page is the default view.
    page = next === "create" ? null : next;
    // Inside a video a page is a picker over it, and the URL stays the video's.
    if (mode === "cloud" && !hasEditorProject) navigate(homePagePath(page));
  }

  /** True while a guided tool's form replaces the composer on the create page. */
  let guideOpen = false;
  /**
   * The first prompt for a new video, while the follow-up chat plans it with
   * the person (shape, voice over, a look, the price); null when it is closed.
   */
  let briefPrompt: string | null = null;
  $: briefImages = stagedAssets
    .filter(
      (asset) =>
        asset.mimeType.startsWith("image/") && stagedPreviews[asset.id],
    )
    .map((asset) => ({
      name: asset.name,
      role:
        asset.intent === "reference"
          ? ("reference" as const)
          : ("asset" as const),
      src: stagedPreviews[asset.id]!,
    }));

  /** The first prompt goes to the follow-up chat; nothing is generated or charged yet. */
  function openBrief(prompt: string): void {
    briefPrompt = prompt;
    assistantDraft = "";
    // The chat stands on the generator's page, which it goes back to when closed.
    page = hasEditorProject ? null : "generate";
    captureEvent("brief chat opened", { prompt_length: prompt.length });
  }

  /** The shape of the video their welcome goal makes, e.g. vertical for a social ad. */
  function goalAspect(goal: string | undefined): BriefAspect | null {
    const tool = GUIDED_TOOLS.find((item) => item.id === goalById(goal)?.tool);
    const aspect = tool?.aspect;
    return aspect === "16:9" ||
      aspect === "9:16" ||
      aspect === "1:1" ||
      aspect === "4:5"
      ? aspect
      : null;
  }

  /** Back to the composer, with the prompt as it was typed. */
  function closeBrief(): void {
    if (briefPrompt !== null) assistantDraft = briefPrompt;
    briefPrompt = null;
  }

  /** The person confirmed the plan and its price: the film model gets the request. */
  async function confirmBrief(result: {
    brief: string;
    aspect: BriefAspect;
    voiceover: boolean;
    seconds: number;
    title: string | null;
  }): Promise<void> {
    const shown = briefPrompt ?? result.title ?? "";
    briefPrompt = null;
    generationAspect = result.aspect;
    generationNarration = result.voiceover;
    captureEvent("brief chat confirmed", {
      aspect: result.aspect,
      voiceover: result.voiceover,
      seconds: result.seconds,
    });
    await submitAssistant(new SubmitEvent("submit"), {
      text: shown,
      prompt: result.brief,
      aspectRatio: result.aspect,
    });
  }
  /** The guided tool the request in flight came from; the backend writes its brief. */
  let toolInFlight: GuidedToolRequest | null = null;
  /**
   * Staged images whose role the guided start set ("Placed in your video" or
   * "Used as reference only"). The prompt's wording does not change those;
   * the person already chose.
   */
  const pinnedIntentIds = new Set<string>();
  $: guideBrand =
    selectedBrand !== null && brand && brand.revision > 0
      ? {
          name: brand.dna.identity.name,
          logoAssetId:
            brand.assets.find((asset) => asset.role === "logo")?.assetId ??
            null,
        }
      : null;

  /**
   * A guided tool's pictures already uploaded for its storyboard, so making
   * the film does not upload them again. Emptied once the film is sent.
   */
  const toolUploads = new Map<File, LocalAssetReference>();

  /** Stores and uploads one of a guided tool's pictures, once. */
  async function uploadToolPicture(file: File): Promise<LocalAssetReference> {
    const known = toolUploads.get(file);
    if (known?.uploadId) return known;
    const reference = await storeLocalAsset(file, file.name || "Pasted image");
    reference.uploadId = await uploadAsset(workspaceId, file);
    reference.token = `motify-asset://${reference.uploadId}`;
    toolUploads.set(file, reference);
    return reference;
  }

  /**
   * Plans a guided tool's storyboard: uploads its pictures and asks for the
   * beats, for a fixed few credits. Null keeps the form as it is, after
   * saying why.
   */
  async function planToolStoryboard(result: GuideResult): Promise<{
    storyboard: Storyboard;
    uploads: ReadonlyMap<File, string>;
  } | null> {
    if (mode === "cloud" && !currentUser) {
      openAuthDialog("signin");
      showNotice("Sign in to preview your video. Your choices are kept.");
      return null;
    }
    if (!workspaceId) {
      showNotice("Your workspace is still loading. Try again in a moment.");
      return null;
    }
    captureEvent("guided storyboard requested", {
      type: result.tool.id,
      images: result.files.length,
      seconds: result.tool.seconds,
    });
    try {
      const references = await Promise.all(
        result.files.map(({ file }) => uploadToolPicture(file)),
      );
      const uploads = new Map(
        result.files.map(({ file }, index) => [
          file,
          references[index]!.uploadId!,
        ]),
      );
      const logo = result.files.find((item) => item.logo)?.file;
      const planned = await new ProjectsApi().planStoryboard({
        workspaceId,
        message: result.message,
        tool: logo ? { ...result.tool, logo: uploads.get(logo)! } : result.tool,
        assets: result.files.map(({ file, intent }) => ({
          assetId: uploads.get(file)!,
          role: intent,
        })),
        brandId: selectedBrand === null ? null : (brand?.id ?? undefined),
        aspectRatio: result.aspect,
        quotedCredits: STORYBOARD_CREDITS,
      });
      if (planned.credits) applyServerCharge(planned.credits);
      void refreshCredits();
      return { storyboard: planned.storyboard, uploads };
    } catch (error) {
      void refreshCredits();
      if (
        error instanceof CloudApiError &&
        error.code === "INSUFFICIENT_CREDITS"
      ) {
        promptOutOfCredits();
        return null;
      }
      showNotice(
        error instanceof Error
          ? error.message
          : "The storyboard could not be made. Try again.",
        6000,
      );
      return null;
    }
  }

  /**
   * Sends a guided tool's request straight away: its images are staged with
   * the roles the person gave them, and the message is the short line they
   * see in the chat. Our brief for the tool is written by the server, never
   * shown. False keeps the form open, as it is while someone signs in.
   */
  async function generateFromTool(result: GuideResult): Promise<boolean> {
    if ($generationStore.isActive) return false;
    if (mode === "cloud" && !currentUser) {
      openAuthDialog("signin");
      showNotice("Sign in to make your video. Your choices are kept.");
      return false;
    }
    captureEvent("guided start finished", {
      type: result.tool.id,
      images: result.files.length,
      seconds: result.tool.seconds,
      language: result.tool.language,
      storyboard: Boolean(result.tool.storyboard),
    });
    generationAspect = result.aspect;
    const staged =
      result.files.length > 0
        ? await stageImages(
            result.files.map(({ file }) => file),
            new Map(result.files.map(({ file, intent }) => [file, intent])),
            toolUploads,
          )
        : new Map<File, LocalAssetReference>();
    toolUploads.clear();
    // The server names the logo to the model by its upload, so it is never
    // taken for one of the pictures.
    const logo = result.files.find((item) => item.logo)?.file;
    const logoUpload = logo ? staged.get(logo)?.uploadId : undefined;
    const message = {
      text: result.message,
      prompt: result.message,
      aspectRatio: result.aspect,
      tool: logoUpload ? { ...result.tool, logo: logoUpload } : result.tool,
    };
    // Our team makes films by hand: the guide stays open until it is sent.
    if (mode === "cloud" && $fulfillmentMode === "manual")
      return openTeamSend(message, false);
    void submitAssistant(new SubmitEvent("submit"), message);
    return true;
  }

  /**
   * The AI Video Editor's composer sent words (and maybe pictures) but no footage:
   * Motify makes it as a motion graphic, through the same planning chat as any prompt.
   */
  async function generateFromHome(
    prompt: string,
    pictures: File[],
  ): Promise<void> {
    assistantDraft = prompt;
    if (pictures.length > 0) await handleChatDrop(pictures);
    await submitAssistant(new SubmitEvent("submit"));
  }

  /** Puts a template's prompt in Tiffy's composer on the create page. */
  function usePromptTemplate(prompt: string, assets: File[] = []): void {
    openPage("generate");
    assistantDraft = prompt;
    void tick().then(() => {
      resizeComposer();
      composerInput?.focus();
    });
    if (assets.length > 0) void handleChatDrop(assets);
  }

  function openMobileSidebar(): void {
    profileMenuOpen = false;
    mobileSidebarOpen = true;
    void tick().then(() => {
      window.setTimeout(() => mobileSidebarClose?.focus(), 0);
    });
  }

  function closeMobileSidebar(): void {
    mobileSidebarOpen = false;
    void tick().then(() => mobileSidebarTrigger?.focus());
  }

  function handleShellKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape" && mobileSidebarOpen) closeMobileSidebar();
    footageLayoutKey(event);
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLowerCase() === "s"
    ) {
      // The browser's own "save page" has no use here.
      event.preventDefault();
      if (hasEditorProject) void saveNow();
    }
  }

  /** Save now: a cloud project skips the wait; a local one writes to disk. */
  async function saveNow(): Promise<void> {
    if (mode === "cloud" && cloudProject) {
      if (footageSaveTimer) clearTimeout(footageSaveTimer);
      await saveSourceInBackground();
      showNotice("Saved.");
    } else await saveSource();
  }

  // The gallery is one instance (it also holds the open project), drawn into
  // the My Videos page while that page is showing.
  $: galleryHost = centerPage === "videos" ? videosHost : null;
  $: if (galleryHost && cloudProjects) void cloudProjects.openManager();
  $: if (centerPage !== "videos") cloudProjects?.closeManager();

  async function copySupportEmail(): Promise<void> {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      supportEmailCopied = true;
      window.setTimeout(() => (supportEmailCopied = false), 2000);
    } catch {
      showNotice(`Email us at ${SUPPORT_EMAIL}.`);
    }
  }

  function closeProfileMenu(event: PointerEvent): void {
    if (profileMenuOpen && !profileMenu?.contains(event.target as Node)) {
      profileMenuOpen = false;
    }
  }

  function handleSidebarNavigation(
    event: CustomEvent<{
      workspaceId: string;
      workspaces: WorkspaceSummary[];
      projects: ProjectSummary[];
    }>,
  ): void {
    sidebarProjects = event.detail.projects;
    recentsLoaded = true;
  }

  /** Refreshes the available profiles and the currently selected Brand DNA. */
  async function loadBrand(): Promise<BrandResource | null> {
    if (mode !== "cloud" || !currentUser) return null;
    try {
      const api = new ProjectsApi();
      const listed = await api.listBrands();
      brandProfiles = listed.profiles;
      if (
        selectedBrand &&
        selectedBrand !== "default" &&
        !listed.profiles.some((profile) => profile.id === selectedBrand)
      ) {
        selectedBrand = null;
      }
      brand =
        selectedBrand === null
          ? null
          : await api.getBrand(
              selectedBrand === "default" ? undefined : selectedBrand,
            );
      return brand;
    } catch {
      return null;
    }
  }

  async function selectBrand(next: string | null): Promise<void> {
    if (next === selectedBrand || $generationStore.isActive) return;
    const prior = selectedBrand;
    selectedBrand = next;
    try {
      if (cloudProject) {
        const updated = await new ProjectsApi().updateProject(cloudProject.id, {
          revision: cloudProject.revision,
          brandSelection: next ?? "none",
        });
        cloudProject = updated;
        await cloudProjects?.registerActiveProject(updated);
      }
      await loadBrand();
    } catch (error) {
      selectedBrand = prior;
      showNotice(
        error instanceof Error ? error.message : "Could not select Brand DNA.",
      );
    }
  }

  /** Brand DNA belongs to the person, so its page takes no workspace. */
  function openBrandKit(): void {
    const route =
      selectedBrand && selectedBrand !== "default"
        ? `${BRAND_ROUTE}?brandId=${encodeURIComponent(selectedBrand)}`
        : BRAND_ROUTE;
    window.open(route, "_blank", "noopener,noreferrer");
  }

  function openRecentProject(projectId: string): void {
    mobileSidebarOpen = false;
    void cloudProjects?.openProjectById(projectId);
  }

  function stageLibraryAsset(asset: WorkspaceAsset, intent: AssetIntent): void {
    if (stagedAssets.some((candidate) => candidate.uploadId === asset.id)) {
      showNotice(
        `${asset.label || asset.fileName} is already in the next prompt.`,
      );
      openPage("generate");
      return;
    }
    if (stagedAssets.length >= MAX_PROMPT_IMAGES) {
      showNotice(`A prompt can use up to ${MAX_PROMPT_IMAGES} images.`);
      openPage("create");
      return;
    }
    stagedAssets = [
      ...stagedAssets,
      {
        id: asset.id,
        uploadId: asset.id,
        name: asset.label || asset.fileName,
        mimeType: asset.contentType,
        token: `motify-asset://${asset.id}`,
        intent,
      },
    ];
    openPage("generate");
    showNotice(
      `${asset.label || asset.fileName} added to the next prompt${intent === "reference" ? " as a visual reference" : ""}.`,
    );
  }

  function useLibraryAsset(asset: WorkspaceAsset): void {
    stageLibraryAsset(asset, "asset");
  }

  function openLocalPanel(tab: "presets" | "source" | "assets"): void {
    sourceOpen = tab === "source";
    localPanelView = tab;
    localPanelOpen = true;
  }

  function openTimelineSource(): void {
    sourceOpen = true;
    showNotice("Opened the HTML source for the active GSAP composition.");
  }

  /** Every image on the clipboard: a screenshot, or several files copied from a folder. */
  async function handlePaste(event: ClipboardEvent): Promise<void> {
    if (!event.clipboardData) return;
    const files = Array.from(event.clipboardData.items)
      .filter((item) => item.kind === "file")
      .flatMap((item) => item.getAsFile() ?? [])
      .filter((file) => file.type.startsWith("image/") || isVideoFile(file));
    if (files.length === 0) return;
    event.preventDefault();
    await stageImages(files);
  }

  async function handleMediaUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    await handleChatDrop(files);
  }

  /**
   * Adds a song to the workspace's music library and picks it for the next
   * message, so "drop a song, describe the film" is one motion.
   */
  async function addAudioFile(file: File): Promise<void> {
    if (!workspaceId) {
      showNotice("Sign in to add music.");
      return;
    }
    uploadingMedia = true;
    uploadProgress = 0;
    uploadName = file.name;
    showNotice(`Adding ${file.name}...`);
    try {
      const track = await addTrackToLibrary(
        musicApi,
        workspaceId,
        file,
        (percentage) => (uploadProgress = percentage),
      );
      void refreshMusicLibrary(musicApi, workspaceId);
      const selected = selectAudioTrack(track);
      captureEvent("media uploaded", { file_type: "audio" });
      showNotice(
        selected
          ? `${track.title} is ready to score your next prompt.`
          : `${track.title} was added to your library. A message can use up to ${MAX_SELECTED_AUDIO} songs.`,
      );
    } catch (error: unknown) {
      showNotice(
        `Upload failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      uploadingMedia = false;
      uploadProgress = 0;
      uploadName = "";
    }
  }

  /** Songs, images and videos dropped on the chat; anything else is turned away. */
  async function handleChatDrop(files: File[]): Promise<void> {
    const isVisual = (file: File) =>
      !isAudioFile(file) &&
      (file.type.startsWith("image/") || isVideoFile(file));
    const rejected = files.find(
      (file) => !isAudioFile(file) && !isVisual(file),
    );
    if (rejected)
      showNotice(`${rejected.name} is not an image, video or audio file.`);
    const images = files.filter(isVisual);
    if (images.length > 0) await stageImages(images);
    for (const file of files.filter(isAudioFile)) await addAudioFile(file);
  }

  /** Picking a song in the music panel sends you back to the prompt it is for. */
  function useAudioTrack(track: AudioTrack): void {
    if (!selectAudioTrack(track)) {
      showNotice(`A message can use up to ${MAX_SELECTED_AUDIO} songs.`);
      return;
    }
    openPage("generate");
    showNotice(`${track.title} will score your next prompt.`);
    void tick().then(() => composerInput?.focus());
  }

  /**
   * Takes a song out of the film: the project stops being scored to it, its
   * player leaves the source, and the change is saved. Detaching comes first,
   * so a failed save can only leave a stale tag for the next generation to
   * drop, never a track the model is told it must use.
   */
  async function removeAudioFromProject(track: AudioTrack): Promise<void> {
    const projectId = cloudProject?.id ?? backendGenerationProjectId;
    if (!projectId) return;
    await musicApi.detachProjectAudio(projectId, track.id);
    void refreshProjectAudio(musicApi, projectId);
    const html = cloudFiles["composition.html"];
    const stripped = removeAudioTrackFromComposition(html, track.id);
    if (stripped === html) {
      showNotice(`${track.title} removed from this project.`);
      return;
    }
    cloudFiles = { ...cloudFiles, "composition.html": stripped };
    const hydrated = await hydrateGenerationAssets(
      hydratePresetAssets(combineCompositionSource(cloudFiles)),
    );
    const previousObjectUrls = assetObjectUrls;
    mountComposition(
      createDynamicComposition(hydrated.source, cloudFiles["timeline.js"], {
        id: activeComposition.id,
        title: activeComposition.title,
        width: activeComposition.width,
        height: activeComposition.height,
        fps: activeComposition.fps,
        duration: activeComposition.duration,
        scenes: activeComposition.scenes,
      }),
      runtime?.exportEditorState(),
    );
    assetObjectUrls = hydrated.objectUrls;
    previousObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    await saveSource();
    showNotice(`${track.title} removed from the film.`);
  }

  /**
   * A restored chat's thumbnails point at object URLs from the session that
   * saved it, which a reload has revoked. Each is rebuilt from the browser's
   * own copy of the file, or else the uploaded one, so a sent image stays on
   * the message it was sent with. One that can't be loaded shows its name.
   */
  let messagePreviewUrls: string[] = [];

  async function restoreMessagePreviews(): Promise<void> {
    const sequence = previewLoadSequence;
    // Only links saved by an earlier session are stale; a message sent while
    // these load carries a live one.
    const stale = new Set(
      assistantMessages.flatMap((message) =>
        (message.attachments ?? []).flatMap(({ previewUrl }) =>
          previewUrl?.startsWith("blob:") ? [previewUrl] : [],
        ),
      ),
    );
    const restored = new Map<string, string>();
    for (const message of assistantMessages) {
      for (const attachment of message.attachments ?? []) {
        if (attachment.kind === "audio" || restored.has(attachment.id)) {
          continue;
        }
        try {
          const blob = await readLocalAsset(attachment.id);
          const url = blob
            ? URL.createObjectURL(blob)
            : await loadAssetObjectUrl(attachment.uploadId ?? attachment.id);
          messagePreviewUrls = [...messagePreviewUrls, url];
          restored.set(attachment.id, url);
        } catch {
          // Not stored here, and not an uploaded asset: the name stands in.
        }
      }
    }
    // Another project opened meanwhile: these thumbnails are not its own.
    if (sequence !== previewLoadSequence) {
      restored.forEach((url) => URL.revokeObjectURL(url));
      return;
    }
    assistantMessages = assistantMessages.map((message) =>
      message.attachments
        ? {
            ...message,
            attachments: message.attachments.map(
              ({ previewUrl, ...attachment }) => {
                if (!previewUrl || !stale.has(previewUrl)) {
                  return previewUrl
                    ? { ...attachment, previewUrl }
                    : attachment;
                }
                const url = restored.get(attachment.id);
                // A revoked object URL would render as a broken image.
                return url ? { ...attachment, previewUrl: url } : attachment;
              },
            ),
          }
        : message,
    );
  }

  async function ensureStagedPreviews(
    assets: readonly LocalAssetReference[],
  ): Promise<void> {
    for (const asset of assets) {
      if (stagedPreviews[asset.id]) continue;
      try {
        const blob = await readLocalAsset(asset.id);
        if (!blob && asset.uploadId) {
          const cloudPreview = await hydrateCloudAssetTokens(asset.token);
          stagedPreviews = {
            ...stagedPreviews,
            [asset.id]: cloudPreview.source,
          };
          continue;
        }

        if (!blob) continue;
        stagedPreviews = {
          ...stagedPreviews,
          [asset.id]: URL.createObjectURL(blob),
        };
      } catch {
        // The chip still renders with its filename if the thumbnail fails.
      }
    }
  }

  async function hydrateGenerationAssets(source: string): Promise<{
    source: string;
    objectUrls: string[];
  }> {
    const local = await hydrateAssetTokens(source, stagedAssets);
    const cloud = await hydrateCloudAssetTokens(local.source);
    return {
      source: cloud.source,
      objectUrls: [...local.objectUrls, ...cloud.objectUrls],
    };
  }

  /** Images already attached to the open project remain available on follow-ups. */
  $: openProjectId = cloudProject?.id ?? (backendGenerationProjectId || "");
  $: if (mode === "cloud") {
    void refreshProjectAudio(musicApi, openProjectId || null);
  }

  // Attachment meaning comes from the message: e.g. “match this style” is a
  // reference, while “use this as the background” is placeable media.
  $: classifiedAssets = stagedAssets;

  async function removeStagedAsset(asset: LocalAssetReference): Promise<void> {
    if (cloudProject && asset.uploadId) {
      await new ProjectsApi().detachProjectAsset(
        cloudProject.id,
        asset.uploadId,
      );
    }
    stagedAssets = stagedAssets.filter((item) => item.id !== asset.id);
    const preview = stagedPreviews[asset.id];
    if (preview) {
      URL.revokeObjectURL(preview);
      const next = { ...stagedPreviews };
      delete next[asset.id];
      stagedPreviews = next;
    }
    showNotice(`${asset.name} will not be sent with the next prompt.`);
    scheduleDraftSave();
  }

  /**
   * A preset is not the user's project: its images, chat, and directorial plan
   * must not ride along into the next generation.
   */
  function resetAssistantSession(): void {
    projectStarted = true;
    Object.values(stagedPreviews).forEach((url) => URL.revokeObjectURL(url));
    stagedPreviews = {};
    messagePreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    messagePreviewUrls = [];
    stagedAssets = [];
    pinnedIntentIds.clear();
    selectedAudio.set([]);
    assistantMessages = [];
    footageQuestion = null;
    footageCutQuestion = null;
    assistantDraft = "";
    generationPlan = null;
  }

  function beginUploadPreview(file: File, name: string): void {
    clearUploadPreview();
    uploadPreview = URL.createObjectURL(file);
    uploadName = name;
  }

  function clearUploadPreview(): void {
    if (uploadPreview) URL.revokeObjectURL(uploadPreview);
    uploadPreview = null;
    uploadName = "";
  }

  /**
   * Uploads images and videos for the next prompt, a few at a time, keeping
   * the order they were picked in. Past the per-prompt limits the rest are
   * left out, and one failed upload does not stop the others. A file given a
   * role in `intents` keeps it when the message is sent.
   */
  async function stageImages(
    files: File[],
    intents?: ReadonlyMap<File, AssetIntent>,
    uploaded?: ReadonlyMap<File, LocalAssetReference>,
  ): Promise<Map<File, LocalAssetReference>> {
    const stagedBySource = new Map<File, LocalAssetReference>();
    const room = MAX_PROMPT_IMAGES - stagedAssets.length;
    if (room <= 0) {
      showNotice(
        `A prompt can use up to ${MAX_PROMPT_IMAGES} images and videos.`,
      );
      return stagedBySource;
    }
    let videoRoom =
      MAX_PROMPT_VIDEOS -
      stagedAssets.filter((asset) => asset.mimeType.startsWith("video/"))
        .length;
    const tooLong = files.filter(
      (file) => isVideoFile(file) && file.size > VIDEO_MAX_BYTES,
    );
    const accepted = files.filter((file) => {
      if (!isVideoFile(file)) return true;
      if (file.size > VIDEO_MAX_BYTES || videoRoom <= 0) return false;
      videoRoom -= 1;
      return true;
    });
    const picked = accepted.slice(0, room).map((file) => ({
      source: file,
      file: withVideoType(file),
      name: file.name || "Pasted image",
    }));
    const [first] = picked;
    if (!first) {
      showNotice(
        tooLong.length > 0
          ? "Videos are limited to 500 MB."
          : `A prompt can use up to ${MAX_PROMPT_VIDEOS} videos.`,
      );
      return stagedBySource;
    }
    const label =
      picked.length === 1
        ? first.name
        : `${picked.length} ${picked.some(({ file }) => isVideoFile(file)) ? "files" : "images"}`;
    const progress = picked.map(() => 0);
    uploadingMedia = true;
    uploadProgress = 0;
    beginUploadPreview(first.file, label);
    showNotice(`Adding ${label}...`);

    const results: (LocalAssetReference | null)[] = picked.map(() => null);
    const failures: string[] = [];
    let next = 0;
    const worker = async (): Promise<void> => {
      while (next < picked.length) {
        const index = next++;
        const { source, file, name } = picked[index]!;
        try {
          const reference =
            uploaded?.get(source) ?? (await storeLocalAsset(file, name));
          if (workspaceId && !reference.uploadId) {
            reference.uploadId = await uploadAsset(
              workspaceId,
              file,
              (percentage) => {
                progress[index] = percentage;
                uploadProgress = Math.round(
                  progress.reduce((sum, value) => sum + value, 0) /
                    progress.length,
                );
              },
            );
            reference.token = `motify-asset://${reference.uploadId}`;
          }
          const intent = intents?.get(source);
          if (intent) {
            reference.intent = intent;
            pinnedIntentIds.add(reference.id);
          }
          results[index] = reference;
          stagedBySource.set(source, reference);
          captureEvent("media uploaded", {
            file_type: file.type.split("/")[0] || "unknown",
          });
        } catch (error: unknown) {
          failures.push(
            `${name}: ${error instanceof Error ? error.message : "Unknown error"}`,
          );
        } finally {
          progress[index] = 100;
        }
      }
    };
    try {
      await Promise.all(
        Array.from(
          { length: Math.min(UPLOAD_CONCURRENCY, picked.length) },
          worker,
        ),
      );
      const staged = results.filter(
        (reference): reference is LocalAssetReference => reference !== null,
      );
      stagedAssets = [...stagedAssets, ...staged];
      if (staged.length > 0) scheduleDraftSave();
      const skipped = files.length - picked.length - tooLong.length;
      showNotice(
        [
          failures.length > 0
            ? `Upload failed for ${failures.join("; ")}`
            : `${label} ${picked.length === 1 ? "is" : "are"} ready for the next prompt.`,
          tooLong.length > 0
            ? `${tooLong.map((file) => file.name).join(", ")}: videos are limited to 100 MB.`
            : "",
          skipped > 0
            ? `${skipped} left out: a prompt can use up to ${MAX_PROMPT_IMAGES} images and videos, ${MAX_PROMPT_VIDEOS} of them videos.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    } finally {
      uploadingMedia = false;
      uploadProgress = 0;
      clearUploadPreview();
    }
    return stagedBySource;
  }

  function assistantGenerationBasis(ai: GenerationPipeline): GenerationBasis & {
    editorState?: Partial<RuntimeEditorState>;
  } {
    const basis = ai.resolveGenerationBasis(cloudFiles, activeComposition);
    if (basis.generationProfile === "claude-foundation-v1") return basis;
    return { ...basis, editorState: runtime?.exportEditorState() };
  }

  async function generateAndApplyAssistant(
    prompt: string,
    aspectRatio?: CanvasAspect,
  ): Promise<string> {
    projectStarted = true;
    // Read fresh so an edit made on the Brand DNA page is used right away. A
    // brand that cannot be read must not block generation; the copy loaded
    // earlier is still useful when there is one.
    const [ai, loadedBrand] = await Promise.all([
      loadGenerationPipeline(),
      loadBrand(),
    ]);
    const generationBrand =
      selectedBrand === null ? null : (loadedBrand ?? brand);
    const basis = assistantGenerationBasis(ai);
    const requestedCanvas = aspectRatio
      ? canvasSize(
          activeComposition.width,
          activeComposition.height,
          aspectRatio,
        )
      : null;
    if (!cloudProject && !backendGenerationProjectId && workspaceId) {
      const created = await new ProjectsApi().createProject(workspaceId, {
        name: "Untitled Motify Project",
        brandSelection: selectedBrand ?? "none",
        width: requestedCanvas?.width ?? activeComposition.width,
        height: requestedCanvas?.height ?? activeComposition.height,
        fps: activeComposition.fps,
        duration: basis.duration,
        files: basis.files,
      });
      cloudProject = created;
      backendGenerationProjectId = created.id;
      await cloudProjects?.registerActiveProject(created);
      setProjectRoute(created.id, true);
    }
    const currentHtml = combineCompositionSource(basis.files);
    const currentJs = basis.files["timeline.js"] || "";
    const cloudGeneration = Boolean(cloudProject || backendGenerationProjectId);
    const generationAssets = await Promise.all(
      (assetsInFlight ?? stagedAssets).map((asset) =>
        cloudGeneration && asset.uploadId
          ? Promise.resolve({ ...asset, dataBase64: "" })
          : generationAsset(asset),
      ),
    );
    /**
     * Mount, seek and judge one candidate. This runs inside the generation
     * loop, once per pass, so what the frames actually show drives a repair
     * instead of surfacing to the user as an error with a Fix button.
     *
     * Successful validations are kept, keyed by the source they came from, so
     * the pass that ships is not mounted a second time.
     */
    // A re-layout asks for a new canvas. The backend reports what the agent
    // saved; a direct generation may not say, so the request decides.
    const filmSize = (candidate: DirectAiResult) => ({
      width:
        candidate.width ??
        relayoutTarget?.width ??
        requestedCanvas?.width ??
        activeComposition.width,
      height:
        candidate.height ??
        relayoutTarget?.height ??
        requestedCanvas?.height ??
        activeComposition.height,
    });
    const validations = new Map<string, ValidatedGeneration>();
    const renderKey = (candidate: DirectAiResult): string =>
      `${candidate.compositionHtml}\u0000${candidate.timelineJs}`;
    const validateCandidate = async (
      candidate: DirectAiResult,
      lenient = false,
    ): Promise<ValidatedGeneration> => {
      const rendered = await hydrateGenerationAssets(
        hydratePresetAssets(candidate.compositionHtml),
      );
      try {
        return ai.validateGeneratedComposition(
          { ...candidate, ...filmSize(candidate) },
          {
            prompt,
            previousHtml: currentHtml,
            previousDuration: basis.duration,
            previousScenes: basis.scenes,
            requiredAssetTokens: (cloudGeneration ? [] : generationAssets)
              .filter((asset) => asset.intent === "asset")
              .map((asset) => asset.token),
            renderedHtml: rendered.source,
            generationProfile: basis.generationProfile,
            userEditedIds: ai.userEditedIds(basis.editorState),
            lenient,
          },
        );
      } finally {
        rendered.objectUrls.forEach((url) => URL.revokeObjectURL(url));
      }
    };

    const voiceOverEnabled = voiceOverAllowed && generationNarration;
    const voiceNote = generationVoiceNote.trim();
    const result = await ai.generateWithDirectAi(
      voiceOverEnabled && voiceNote
        ? `${prompt}

Voice over direction: ${voiceNote}`
        : prompt,
      {
        backendProjectId:
          cloudProject?.id ?? (backendGenerationProjectId || undefined),
        brandId:
          selectedBrand === null ? null : (generationBrand?.id ?? undefined),
        ...(aspectRatio ? { aspectRatio } : {}),
        ...(toolInFlight ? { tool: toolInFlight } : {}),
        effort: generationEffort,
        model: generationModel,
        tts: voiceOverEnabled,
        compositionHtml: currentHtml,
        timelineJs: currentJs,
        stylesCss: basis.files["styles.css"],
        indexTs: basis.files["index.ts"],
        conversation: assistantMessages,
        editorState: basis.editorState,
        assets: generationAssets,
        audioTrackIds: (audioInFlight ?? $selectedAudio).map(
          (track) => track.id,
        ),
        generationProfile: basis.generationProfile,
        previousPlan: generationPlan ?? undefined,
      },
      (statusMsg) => {
        generationStore.update((state) => ({
          ...state,
          message: statusMsg,
        }));
      },
      async (candidate) => {
        try {
          validations.set(
            renderKey(candidate),
            await validateCandidate(candidate),
          );
          return { ok: true as const };
        } catch (error: unknown) {
          const message =
            error instanceof Error ? error.message : String(error);
          return {
            ok: false as const,
            message,
            fatal: ai.isFatalRenderFailure(message),
          };
        }
      },
      /**
       * Look at the film a repair pass is about to rewrite. The loop calls
       * this only when it is going to spend a pass, and hands over the very
       * complaints that pass will carry, so what comes back answers the
       * question the prompt is asking.
       */
      async (candidate, complaints) => {
        const rendered = await hydrateGenerationAssets(
          hydratePresetAssets(candidate.compositionHtml),
        );
        try {
          return await ai.observeCandidateFilm({
            renderedHtml: rendered.source,
            timelineJs: candidate.timelineJs,
            title: candidate.title,
            ...filmSize(candidate),
            duration: Number(candidate.duration) || basis.duration,
            scenes: candidate.scenes,
            complaints,
          });
        } finally {
          rendered.objectUrls.forEach((url) => URL.revokeObjectURL(url));
        }
      },
    );

    const hydrated = await hydrateGenerationAssets(
      hydratePresetAssets(result.compositionHtml),
    );
    /**
     * The winning pass, mounted once more only if the loop never got a clean
     * validation for it. That second look runs lenient: the loop already spent
     * its repair passes on whatever is still open, so a directorial fault comes
     * back as a note on a film the user can watch rather than an error over an
     * empty canvas.
     */
    const validated =
      validations.get(renderKey(result)) ??
      (await validateCandidate(result, true));
    const title = result.title || "AI Generated Video";
    const resultSize = filmSize(result);
    const adapter = createGeneratedAdapterSource({
      id: activeComposition.id,
      title,
      duration: validated.duration,
      scenes: validated.scenes,
      ...resultSize,
      fps: activeComposition.fps,
    });
    cloudFiles = splitCompositionSource(
      result.compositionHtml,
      result.timelineJs,
      adapter,
    );
    cloudProjects?.setFiles(cloudFiles);
    backendGenerationProjectId =
      result.backendProjectId ?? backendGenerationProjectId;
    if (backendGenerationProjectId) {
      try {
        const latestProject = await new ProjectsApi().getProject(
          backendGenerationProjectId,
        );
        cloudProject = latestProject;
        await cloudProjects?.registerActiveProject(latestProject);
        setProjectRoute(latestProject.id, true);
      } catch {
        // The generated source is usable even if refreshing its gallery card fails.
      }
    }

    const previousObjectUrls = assetObjectUrls;
    const dynamicComp = createDynamicComposition(
      hydrated.source,
      cloudFiles["timeline.js"],
      {
        duration: validated.duration,
        title,
        scenes: validated.scenes,
        ...resultSize,
        fps: activeComposition.fps,
      },
    );
    const carriedEditorState = carryEditorState(
      basis.editorState,
      { html: currentHtml, timelineJs: currentJs },
      { html: result.compositionHtml, timelineJs: result.timelineJs },
    );
    mountComposition(dynamicComp, {
      ...carriedEditorState,
      ...(aspectRatio
        ? {
            canvas: {
              aspect: aspectRatio,
              framing: DEFAULT_CANVAS.framing,
            },
          }
        : {}),
    });
    assetObjectUrls = hydrated.objectUrls;
    previousObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    generationPlan = {
      title,
      subject: prompt,
      duration: validated.duration,
      direction: result.direction,
      seams: result.seams,
      techniques: result.techniques,
    };
    runtime?.seek(0);
    runtime?.play();
    scheduleDraftSave();
    if (validated.warnings.length === 0) return result.reply;
    return `${result.reply}\n\nDirection note: ${validated.warnings.join(" ")}`;
  }

  function buildRepairInstruction(
    errorMessage: string,
    lastPrompt: string,
  ): string {
    return lastPrompt
      ? `The previous generation failed this runtime or quality check: "${errorMessage}".\n\nRegenerate the complete composition for: "${lastPrompt}". Preserve the conversation and supplied images, repair the actual visual/runtime failure, and return strictly valid JSON.`
      : `The previous generation failed this runtime or quality check: "${errorMessage}". Repair it and return a complete valid composition.`;
  }

  /**
   * A backend chat/plan turn answers with words instead of a film and reaches
   * here as a thrown `BackendConversationResponse` rather than a return value
   * — unwrap that into the reply text instead of treating it as a failure.
   */
  async function generateOrBackendReply(
    prompt: string,
    aspectRatio?: CanvasAspect,
  ): Promise<string> {
    try {
      return await generateAndApplyAssistant(prompt, aspectRatio);
    } catch (error: unknown) {
      const { BackendConversationResponse, SendToTeamInstead } =
        await loadGenerationPipeline();
      if (error instanceof BackendConversationResponse) {
        backendGenerationProjectId =
          error.projectId ?? backendGenerationProjectId;
        return error.response;
      }
      // Our team took over making films since this page loaded.
      if (error instanceof SendToTeamInstead && lastSentPrompt) {
        void openTeamSend(lastSentPrompt, false, {
          assets: assetsInFlight ?? [],
          audio: audioInFlight ?? [],
        });
        return "Lots of videos are generating right now, so new requests join a queue. Send yours from the form and we'll send you the film once it's finished.";
      }
      throw error;
    }
  }

  /**
   * The composer starts one line tall and grows with the draft, but only to the
   * point where it still leaves the conversation readable; past that it scrolls
   * instead of eating the panel.
   */
  const COMPOSER_MAX_HEIGHT = 132;

  function resizeComposer(): void {
    if (!composerInput) return;
    composerInput.style.height = "auto";
    composerInput.style.height = `${Math.min(
      composerInput.scrollHeight,
      COMPOSER_MAX_HEIGHT,
    )}px`;
  }

  /** Enter sends, Shift+Enter starts a new line, as in every chat composer. */
  function composerKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (!assistantDraft.trim() || $generationStore.isActive || uploadingMedia)
      return;
    void submitAssistant(new SubmitEvent("submit"));
  }

  /**
   * Generation runs against the signed-in user's workspace, so a prompt from a
   * guest is held rather than dropped: the composer keeps its text, the sign-in
   * dialog opens, and the same prompt is sent the moment the session exists.
   */
  function requireAccount(prompt: string, aspectRatio?: CanvasAspect): boolean {
    if (mode !== "cloud" || currentUser) return true;
    promptHeldForAuth = prompt;
    // Signing in with Google leaves the page, so the held prompt is parked
    // where a landing prompt already waits and is picked up on the way back.
    sessionStorage.setItem("motionly_pending_prompt", prompt);
    if (aspectRatio) sessionStorage.setItem(PENDING_ASPECT_KEY, aspectRatio);
    authDialogMode = "signin";
    authDialogOpen = true;
    return false;
  }

  function openAuthDialog(next: "signin" | "signup" = "signin"): void {
    authDialogMode = next;
    authDialogOpen = true;
  }

  async function handleAuthenticated(user: MotionlyUser): Promise<void> {
    currentUser = user;
    authChecked = true;
    identifyDatadogUser(user);
    identifyAnalyticsUser(user);
    void refreshCredits();
    await cloudProjects?.refreshSession();
    void refreshActivePlan();
    void refreshPromotionBanner();
    void loadBrand();
    // A paid plan skips the team's queue, so ask before a held prompt is sent.
    await refreshFulfillmentMode();
    const held = promptHeldForAuth;
    promptHeldForAuth = "";
    if (held) {
      sessionStorage.removeItem("motionly_pending_prompt");
      sessionStorage.removeItem(PENDING_ASPECT_KEY);
      pendingLandingPrompt = "";
      assistantDraft = held;
      await tick();
      await submitAssistant(new SubmitEvent("submit"));
    }
  }

  function cancelAuthDialog(): void {
    if (promptHeldForAuth) {
      sessionStorage.removeItem("motionly_pending_prompt");
      sessionStorage.removeItem(PENDING_ASPECT_KEY);
    }
    promptHeldForAuth = "";
  }

  async function signOutOfMotify(): Promise<void> {
    try {
      await signOut();
    } catch {
      // A revoked or expired session is already signed out as far as the
      // editor is concerned.
    }
    clearDatadogUser();
    currentUser = null;
    activePlan = null;
    activeSubscription = null;
    exportWithoutWatermark = false;
    maxExportHeight = FREE_MAX_HEIGHT;
    brand = null;
    brandProfiles = [];
    selectedBrand = null;
    profileMenuOpen = false;
    if (!hasEditorProject) openPage("create");
    else page = null;
    resetCredits();
    await cloudProjects?.refreshSession();
    void refreshPromotionBanner();
    showNotice("Signed out of Motify.");
  }

  /**
   * The backend saves an edit inside the message request, before the editor
   * has fetched, judged and mounted it. Anything that fails after that save —
   * a gateway dropping the long request, a stricter client-side check — used
   * to leave the preview on the old film while the project already held the
   * new one, until the user reloaded. When the saved revision moved past the
   * one on screen, mount what was saved. The conversation is kept.
   */
  /** Polls for a save the backend finished after the connection dropped. */
  async function waitForBackgroundGeneration(): Promise<boolean> {
    const projectId = cloudProject?.id ?? backendGenerationProjectId;
    if (!projectId) return false;
    const shownRevision = cloudProject?.revision ?? 0;
    generationStore.update((state) => ({
      ...state,
      message:
        "Still finishing your video — this one is taking a little longer…",
    }));
    const recovered = await waitForSavedGeneration({
      check: () => recoverSavedGeneration(shownRevision),
      stillCurrent: () =>
        (cloudProject?.id ?? backendGenerationProjectId) === projectId,
    });
    if (recovered) void refreshCredits();
    return recovered;
  }

  /**
   * An old version shown only so it can be exported: the film the project
   * really is waits here, and comes back when the export dialog closes. The
   * project is not changed or saved, and no version is made.
   */
  let versionPreview: number | null = null;
  let versionReturn: {
    composition: CompositionDefinition;
    objectUrls: string[];
    editorState: RuntimeEditorState | undefined;
  } | null = null;

  async function downloadProjectVersion(revision: number): Promise<void> {
    if (!cloudProject || $generationStore.isActive || exporting) return;
    if (sourceDirty) await saveSource();
    const project = cloudProject;
    const source = await new ProjectsApi().getVersionSource(
      project.id,
      revision,
    );
    const files = splitCompositionSource(
      source["composition.html"],
      source["timeline.js"],
      cloudFiles["index.ts"],
    );
    const hydrated = await hydrateGenerationAssets(
      hydratePresetAssets(combineCompositionSource(files)),
    );
    versionReturn = {
      composition: activeComposition,
      objectUrls: assetObjectUrls,
      editorState: runtime?.exportEditorState(),
    };
    mountComposition(
      createDynamicComposition(hydrated.source, files["timeline.js"], {
        id: project.id,
        title: `${project.name} (version ${revision})`,
        width: source.width,
        height: source.height,
        fps: source.fps,
        duration: source.duration,
        scenes: source.scenes,
      }),
    );
    assetObjectUrls = hydrated.objectUrls;
    versionPreview = revision;
    runtime?.seek(0);
    await openExportDialog();
  }

  /** Puts the project's own film back after a version was opened to export. */
  function leaveVersionPreview(): void {
    const back = versionReturn;
    versionReturn = null;
    if (versionPreview === null || !back) return;
    const versionUrls = assetObjectUrls;
    mountComposition(back.composition, back.editorState);
    assetObjectUrls = back.objectUrls;
    versionUrls.forEach((url) => URL.revokeObjectURL(url));
  }

  /**
   * Rolls the film back to an old version, which becomes the current one;
   * no new version is made. Unsaved hand edits are saved first, so they
   * become a version instead of being lost.
   */
  async function restoreProjectVersion(revision: number): Promise<void> {
    if (!cloudProject || $generationStore.isActive) return;
    if (sourceDirty) await saveSource();
    const shownRevision = cloudProject.revision;
    await musicApi.restoreVersion(cloudProject.id, revision, shownRevision);
    // The version's songs are put back with it.
    void refreshProjectAudio(musicApi, cloudProject.id);
    recoverFailure = "";
    if (!(await recoverSavedGeneration(shownRevision))) {
      showNotice(
        `Version ${revision} is restored, but the preview could not refresh${recoverFailure ? ` (${recoverFailure})` : ""}. Reopen the video to see it.`,
      );
    }
    assistantMessages = [
      ...assistantMessages,
      { role: "assistant", text: `Restored version ${revision}.` },
    ];
    captureEvent("project version restored", { revision });
    scheduleDraftSave();
  }

  /** Why the last recovery could not load the saved film, for a restore to say. */
  let recoverFailure = "";

  async function recoverSavedGeneration(
    shownRevision = cloudProject?.revision ?? 0,
  ): Promise<boolean> {
    const projectId = cloudProject?.id ?? backendGenerationProjectId;
    if (!projectId) return false;
    try {
      const api = new ProjectsApi();
      // Asked together: the source is only used if the project moved on.
      const [latestProject, source] = await Promise.all([
        api.getProject(projectId),
        api.getSource(projectId),
      ]);
      if (latestProject.revision <= shownRevision) return false;
      const files = splitCompositionSource(
        source["composition.html"],
        source["timeline.js"],
        cloudFiles["index.ts"],
      );
      const hydrated = await hydrateGenerationAssets(
        hydratePresetAssets(combineCompositionSource(files)),
      );
      cloudFiles = files;
      cloudProject = latestProject;
      backendGenerationProjectId = latestProject.id;
      cloudProjects?.setFiles(files);
      await cloudProjects?.registerActiveProject(latestProject);
      const previousObjectUrls = assetObjectUrls;
      // No editor state: overrides from before the edit would mask it.
      mountComposition(
        createDynamicComposition(hydrated.source, files["timeline.js"], {
          id: latestProject.id,
          title: latestProject.name,
          width: latestProject.width,
          height: latestProject.height,
          fps: latestProject.fps,
          duration: latestProject.duration,
          scenes: latestProject.scenes,
        }),
      );
      assetObjectUrls = hydrated.objectUrls;
      previousObjectUrls.forEach((url) => URL.revokeObjectURL(url));
      runtime?.seek(0);
      scheduleDraftSave();
      return true;
    } catch (error) {
      // Nothing newer could be loaded; the original error stands.
      recoverFailure = error instanceof Error ? error.message : "";
      return false;
    }
  }

  /**
   * The staged pictures with how each is used. The prompt decides: clear
   * wording can also change a saved role; otherwise the saved role is
   * preserved and an ambiguous new paste is placed so it cannot be silently
   * ignored.
   */
  function resolveStagedIntents(prompt: string): LocalAssetReference[] {
    const imageIntentPrompt =
      stagedAssets.length <= 1 || appliesToAllImages(prompt) ? prompt : "";
    return stagedAssets.map((asset) => ({
      ...asset,
      intent:
        pinnedIntentIds.has(asset.id) && asset.intent
          ? asset.intent
          : resolveAssetIntent(imageIntentPrompt, asset.intent),
    }));
  }

  /**
   * Opens the send-to-team popup for a message, with the pictures and music
   * staged for it. Resolves once the popup closes, true if the request went.
   */
  function openTeamSend(
    message: TeamMessage,
    fromDraft: boolean,
    staged: { assets: LocalAssetReference[]; audio: AudioTrack[] } = {
      assets: resolveStagedIntents(message.prompt),
      audio: $selectedAudio,
    },
  ): Promise<boolean> {
    teamSend?.done?.(false);
    return new Promise((done) => {
      teamSend = { message, fromDraft, ...staged, done };
      teamDialogOpen = true;
    });
  }

  function closeTeamSend(): void {
    const closing = teamSend;
    teamSend = null;
    closing?.done?.(closing.sent === true);
  }

  /**
   * Sends the message in the popup to our team. A first message gets a
   * project of its own to hold its pictures, but the editor never opens: the
   * person stays where they are and the film arrives on Telegram or by email.
   */
  async function sendToTeam(
    telegram: string | undefined,
  ): Promise<FilmRequest> {
    const pending = teamSend;
    if (!pending) throw new Error("There is nothing to send.");
    if (!workspaceId) throw new Error("Sign in again to send your request.");
    const { message } = pending;
    const api = new ProjectsApi();
    const openProjectId = cloudProject?.id ?? backendGenerationProjectId;
    if (!openProjectId && !pending.projectId) {
      const size = message.aspectRatio
        ? canvasSize(
            activeComposition.width,
            activeComposition.height,
            message.aspectRatio,
          )
        : { width: activeComposition.width, height: activeComposition.height };
      const created = await api.createProject(workspaceId, {
        name: message.text.replace(/\s+/g, " ").slice(0, 60) || "Film request",
        brandSelection: selectedBrand ?? "none",
        ...size,
        fps: activeComposition.fps,
        duration: 5,
        files: blankProjectFiles,
      });
      pending.projectId = created.id;
    }
    const projectId = openProjectId || pending.projectId!;
    const brandId = selectedBrand === null ? null : (brand?.id ?? undefined);
    let request: FilmRequest;
    try {
      request = await api.submitFilmRequest(projectId, {
        message: message.prompt,
        ...(brandId !== undefined ? { brandId } : {}),
        ...(message.aspectRatio ? { aspectRatio: message.aspectRatio } : {}),
        ...(message.tool ? { tool: message.tool } : {}),
        effort: generationEffort,
        model: generationModel,
        tts: voiceOverAllowed && generationNarration,
        assets: pending.assets.flatMap((asset) =>
          asset.uploadId
            ? [
                {
                  assetId: asset.uploadId,
                  role:
                    asset.intent === "reference"
                      ? ("reference" as const)
                      : ("asset" as const),
                },
              ]
            : [],
        ),
        ...(pending.audio.length
          ? { audio: pending.audio.map((track) => ({ trackId: track.id })) }
          : {}),
        ...(telegram ? { telegram } : {}),
      });
    } catch (error) {
      if (error instanceof CloudApiError && error.code === "FULFILLMENT_AI") {
        setFulfillmentMode("ai");
        throw new Error(
          "Our AI is making films again. Close this and send your message once more.",
        );
      }
      throw error;
    }
    pending.sent = true;
    captureEvent("film request sent", {
      reference_asset_count: pending.assets.length,
    });
    if (pending.fromDraft) {
      assistantDraft = "";
      void tick().then(resizeComposer);
    }
    const sentIds = new Set(pending.assets.map((asset) => asset.id));
    stagedAssets = stagedAssets.filter((asset) => !sentIds.has(asset.id));
    pinnedIntentIds.clear();
    if (pending.audio.length) selectedAudio.set([]);
    if (openProjectId) showFilmRequest(request);
    return request;
  }

  /**
   * `scoped` sends an edit for one canvas element: the chat shows what the
   * user typed while Tiffy receives it with the element's identity attached.
   */
  async function submitAssistant(
    event: SubmitEvent,
    scoped?: {
      text: string;
      prompt: string;
      aspectRatio?: CanvasAspect;
      tool?: GuidedToolRequest;
    },
  ): Promise<void> {
    event.preventDefault();
    // Pictures alone are a complete request: with no words, the film is made from them.
    const picturesOnly =
      !scoped && !assistantDraft.trim() && stagedAssets.length > 0;
    const picturesPrompt = "Make a video from the attached images.";
    const shownText = picturesOnly
      ? picturesPrompt
      : (scoped?.text ?? assistantDraft).trim();
    const prompt = picturesOnly
      ? picturesPrompt
      : (scoped?.prompt ?? assistantDraft).trim();
    const aspectRatio =
      scoped?.aspectRatio ??
      (!cloudProject && !backendGenerationProjectId
        ? generationAspect
        : undefined);
    if (!prompt || $generationStore.isActive) return;
    if (!requireAccount(prompt, aspectRatio)) return;
    // A new video's first prompt is planned in the follow-up chat first.
    if (!scoped && mode === "cloud" && !hasEditorProject) {
      openBrief(picturesOnly ? "" : prompt);
      return;
    }
    // A footage project is edited, not regenerated: the message is an instruction to its cut.
    if (footageEdit && cloudProject && !scoped) {
      assistantDraft = "";
      void runFootageInstruction(prompt);
      return;
    }
    // Our team makes films by hand right now: a popup sends it to them.
    if (mode === "cloud" && $fulfillmentMode === "manual") {
      void openTeamSend(
        {
          text: shownText,
          prompt,
          ...(aspectRatio ? { aspectRatio } : {}),
          ...(scoped?.tool ? { tool: scoped.tool } : {}),
        },
        !scoped,
      );
      return;
    }
    lastSentPrompt = {
      text: shownText,
      prompt,
      ...(aspectRatio ? { aspectRatio } : {}),
      ...(scoped?.tool ? { tool: scoped.tool } : {}),
    };
    // The first prompt turns the create page into this video's chat.
    projectStarted = true;
    page = null;

    const sentAudio = $selectedAudio;
    const resolvedAssets = resolveStagedIntents(prompt);
    stagedAssets = resolvedAssets;
    const sentAttachments: MessageAttachment[] = [
      ...resolvedAssets.map((asset) => ({
        id: asset.id,
        ...(asset.uploadId ? { uploadId: asset.uploadId } : {}),
        name: asset.name,
        ...(stagedPreviews[asset.id]
          ? { previewUrl: stagedPreviews[asset.id] }
          : {}),
        ...(asset.intent ? { intent: asset.intent } : {}),
        ...(asset.mimeType.startsWith("video/")
          ? { kind: "video" as const }
          : {}),
      })),
      ...sentAudio.map((track) => ({
        id: track.id,
        name: track.title,
        kind: "audio" as const,
      })),
    ];
    assistantMessages = [
      ...assistantMessages,
      {
        role: "user",
        text: shownText,
        ...(sentAttachments.length ? { attachments: sentAttachments } : {}),
      },
    ];
    scheduleDraftSave();
    if (!scoped) assistantDraft = "";
    assetsInFlight = resolvedAssets.length ? [...resolvedAssets] : null;
    stagedAssets = [];
    pinnedIntentIds.clear();
    audioInFlight = sentAudio.length ? [...sentAudio] : null;
    toolInFlight = scoped?.tool ?? null;
    selectedAudio.set([]);
    await tick();
    resizeComposer();

    const generationStartedAt = performance.now();
    clearLastCharge();
    longGeneration = prompt.length >= 1_000;
    activityVerb = activityVerbs[0] ?? "Reading your brief";
    captureEvent("ai generation started", { prompt_length: prompt.length });
    if (firstVideoPending) {
      captureEvent("first generation started", {
        prompt_length: prompt.length,
      });
    }
    generationStore.set({
      isActive: true,
      status: "GENERATING",
      stage: "GENERATING",
      progress: 20,
      message: "",
    });

    try {
      const reply = await generateOrBackendReply(prompt, aspectRatio);
      generationStore.set({
        isActive: false,
        status: "COMPLETED",
        stage: "COMPLETED",
        progress: 100,
        message: reply,
      });
      captureEvent("ai generation completed", {
        duration_ms: Math.round(performance.now() - generationStartedAt),
        reference_asset_count: sentAttachments.length,
      });
      showNotice("Tiffy updated the composition.");
      handleFirstVideoFinished(
        Math.round(performance.now() - generationStartedAt),
      );
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : "AI generation failed.";
      const recovered = mayStillBeRunning(err)
        ? await waitForBackgroundGeneration()
        : await recoverSavedGeneration();
      if (recovered) {
        const recoveredMessage =
          "Your change was saved. I loaded the latest version into the preview.";
        generationStore.set({
          isActive: false,
          status: "COMPLETED",
          stage: "COMPLETED",
          progress: 100,
          message: recoveredMessage,
        });
        captureEvent("ai generation recovered", {
          duration_ms: Math.round(performance.now() - generationStartedAt),
          error_type: err instanceof Error ? err.name : "unknown",
        });
        showNotice("Tiffy updated the composition.");
        handleFirstVideoFinished(
          Math.round(performance.now() - generationStartedAt),
        );
        return;
      }
      captureEvent("ai generation failed", {
        duration_ms: Math.round(performance.now() - generationStartedAt),
        error_type: err instanceof Error ? err.name : "unknown",
      });
      generationStore.set({
        isActive: false,
        status: "FAILED",
        stage: "FAILED",
        progress: 0,
        message: "",
        error: errorMsg,
      });
      const formattedError = failureMessage(err, errorMsg);
      if (assistantMessages.at(-1)?.text !== formattedError) {
        assistantMessages = [
          ...assistantMessages,
          { role: "assistant", text: formattedError },
        ];
      }
      showNotice(isRetryMessage(formattedError) ? formattedError : errorMsg);
    } finally {
      assetsInFlight = null;
      audioInFlight = null;
      toolInFlight = null;
      // The backend attaches songs when a message arrives, whether it answered
      // with a film or only a reply, so the project's list is reread either way.
      void refreshProjectAudio(
        musicApi,
        cloudProject?.id ?? (backendGenerationProjectId || null),
      );
    }
  }

  async function toggleElementPrompt(): Promise<void> {
    elementPromptOpen = !elementPromptOpen;
    if (!elementPromptOpen) return;
    await tick();
    elementPromptInput?.focus();
  }

  /**
   * Describes the selected layer so Tiffy can find it in composition.html.
   * The runtime's own id attribute is stripped because it is not in the source.
   */
  function selectedElementBrief(): string {
    const element = selectedId ? runtime?.elements.get(selectedId) : undefined;
    if (!element) return "";
    const clone = element.cloneNode(true) as HTMLElement;
    for (const node of [clone, ...clone.querySelectorAll<HTMLElement>("*")]) {
      node.removeAttribute("data-motionly-id");
      node.removeAttribute("style");
    }
    const markup = clone.outerHTML.replace(/\s+/g, " ");
    const excerpt = markup.length > 600 ? `${markup.slice(0, 600)}…` : markup;
    const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
    return [
      `Registered timeline id: "${selectedId}"`,
      selectedEditorGroup ? `Editor label: "${selectedEditorGroup.label}"` : "",
      text ? `Visible text: "${text.slice(0, 160)}"` : "",
      `Markup: ${excerpt}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  async function submitElementPrompt(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const request = elementPromptDraft.trim();
    if (!request || !selectedId || $generationStore.isActive) return;
    const label = selectedEditorGroup?.label ?? selectedId;
    const prompt = [
      `Edit only this one element of the current composition. Keep every other element, scene, timing, and transition exactly as it is.`,
      selectedElementBrief(),
      `Requested change: ${request}`,
    ].join("\n\n");
    elementPromptDraft = "";
    elementPromptOpen = false;
    await submitAssistant(new SubmitEvent("submit"), {
      text: `${label}: ${request}`,
      prompt,
    });
  }

  function elementPromptKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      elementPromptOpen = false;
      previewStage?.focus();
    }
  }

  // The server does not charge a request that fails (see direct-ai.ts), so a
  // dropped connection or server fault is safe to retry as-is.
  const RETRY_NOTICE =
    "Sorry, we ran into a problem and couldn't finish this video. Please retry — you're only charged for videos that finish, so this one cost nothing.";

  function isTransientFailure(error: unknown): boolean {
    if (error instanceof GenerationJobLostError) return true;
    if (error instanceof CloudApiError) {
      return error.status === 0 || error.status === 408 || error.status >= 500;
    }
    const text = error instanceof Error ? error.message : String(error);
    return /failed to fetch|networkerror|network error|network request failed|load failed|timed? ?out|aborted|502|503|504/i.test(
      text,
    );
  }

  /**
   * The connection was lost rather than answered: a network drop, or a
   * gateway error page with no backend error code. The backend may still be
   * running, so it is worth waiting for its save. A backend that answered
   * with its own error has already stopped (and released the credits).
   */
  function mayStillBeRunning(error: unknown): boolean {
    if (error instanceof GenerationJobLostError) return true;
    if (error instanceof CloudApiError) {
      return error.code === "REQUEST_FAILED" && error.status >= 502;
    }
    return isTransientFailure(error);
  }

  function failureMessage(error: unknown, fallback: string): string {
    if (isTransientFailure(error)) return RETRY_NOTICE;
    const text = error instanceof Error ? error.message : fallback;
    return text.startsWith("Error:") ? text : `Error: ${text}`;
  }

  function isRetryMessage(text: string): boolean {
    return text === RETRY_NOTICE;
  }

  async function retryLastPrompt(): Promise<void> {
    if (!lastSentPrompt || $generationStore.isActive) return;
    await submitAssistant(new SubmitEvent("submit"), lastSentPrompt);
  }

  function isErrorMessage(text: string): boolean {
    return (
      text.startsWith("Error:") ||
      text.includes("JSON at position") ||
      text.includes("Expected ',' or '}'") ||
      text.includes("SyntaxError") ||
      text.includes("AI generation error") ||
      text.includes("AI generation failed")
    );
  }

  async function handleFixError(errorMessage: string): Promise<void> {
    if ($generationStore.isActive) return;

    let lastPrompt = "";
    for (let i = assistantMessages.length - 1; i >= 0; i--) {
      const msg = assistantMessages[i];
      if (msg && msg.role === "user" && !msg.text.startsWith("Fix:")) {
        lastPrompt = msg.text;
        break;
      }
    }

    const fixInstruction = buildRepairInstruction(errorMessage, lastPrompt);
    clearLastCharge();

    assistantDraft = "";
    assistantMessages = [
      ...assistantMessages,
      { role: "user", text: "Fix: Repair composition JSON error" },
    ];

    generationStore.set({
      isActive: true,
      status: "GENERATING",
      stage: "GENERATING",
      progress: 20,
      message: "Tiffy is fixing the composition...",
    });

    try {
      const reply = await generateAndApplyAssistant(fixInstruction);
      generationStore.set({
        isActive: false,
        status: "COMPLETED",
        stage: "COMPLETED",
        progress: 100,
        message: reply,
      });
      showNotice("Tiffy repaired the composition.");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "AI fix failed.";
      if (mayStillBeRunning(err) && (await waitForBackgroundGeneration())) {
        generationStore.set({
          isActive: false,
          status: "COMPLETED",
          stage: "COMPLETED",
          progress: 100,
          message: "Your change was saved. I loaded the latest version.",
        });
        showNotice("Tiffy repaired the composition.");
        return;
      }
      generationStore.set({
        isActive: false,
        status: "FAILED",
        stage: "FAILED",
        progress: 0,
        message: "",
        error: errorMsg,
      });
      const formattedError = failureMessage(err, errorMsg);
      if (assistantMessages.at(-1)?.text !== formattedError) {
        assistantMessages = [
          ...assistantMessages,
          { role: "assistant", text: formattedError },
        ];
      }
      showNotice(isRetryMessage(formattedError) ? formattedError : errorMsg);
    }
  }

  /**
   * A prompt handed over from motionly.site runs through the same generation
   * as the chat composer. Waiting for a cloud workspace left guests with the
   * prompt parked and nothing happening.
   */
  async function runLandingPrompt(): Promise<void> {
    if (!pendingLandingPrompt || landingPromptStarted) return;
    // A new account's first prompt waits for onboarding rather than spending credits mid-tour.
    if (newAccountLanding || welcomeOpen || tourIndex !== null) return;
    if (mode === "cloud" && currentUser && !onboardingChecked) return;
    // A prompt handed over by a guest waits behind the sign-in dialog instead
    // of being spent, and resumes from sessionStorage once the session exists.
    if (mode === "cloud" && !currentUser) {
      if (authChecked) openAuthDialog("signup");
      return;
    }
    if (!workspaceId) return;
    landingPromptStarted = true;
    // Into the home composer, unsent: they add footage or send it themselves.
    homeDraft = pendingLandingPrompt;
    pendingLandingPrompt = "";
    sessionStorage.removeItem("motionly_pending_prompt");
    sessionStorage.removeItem(PENDING_ASPECT_KEY);
    openPage("create");
  }

  function handleCloudReady(event: CustomEvent<{ workspaceId: string }>): void {
    workspaceId = event.detail.workspaceId;
    void refreshActivePlan();
    void restoreProjectFromRoute();
    void runLandingPrompt();
  }

  function pickModel(model: GenerationModel): void {
    pickedModel = model;
    try {
      localStorage.setItem(PICKED_MODEL_KEY, model);
    } catch {
      // Private browsing: the pick lasts until the page is closed.
    }
  }

  function openPricing(): void {
    window.open(PRICING_URL, "_blank", "noopener");
  }

  async function refreshActivePlan(): Promise<void> {
    if (!currentUser || !workspaceId) {
      activePlan = null;
      activeSubscription = null;
      exportWithoutWatermark = false;
      maxExportHeight = FREE_MAX_HEIGHT;
      return;
    }
    try {
      const subscription = await musicApi.getSubscription(workspaceId);
      activeSubscription = subscription;
      activePlan =
        subscription.status === "active" && subscription.plan
          ? subscription.plan
          : null;
      exportWithoutWatermark =
        subscription.entitlements?.exportWithoutWatermark ??
        subscription.status === "active";
      maxExportHeight =
        subscription.entitlements?.maxExportHeight ?? FREE_MAX_HEIGHT;
    } catch {
      // Keep the last plan we read: a network blip must not watermark a
      // subscriber's export.
    }
  }

  async function refreshPromotionBanner(): Promise<void> {
    try {
      const banner = await musicApi.getPromotionBanner();
      activePromotion = banner;
      promotionBanner =
        banner &&
        sessionStorage.getItem(`motify_promotion_dismissed:${banner.id}`) !==
          "true"
          ? banner
          : null;
    } catch {
      // Promotions are optional and must never block the editor shell.
    }
  }

  function dismissPromotion(): void {
    if (!promotionBanner) return;
    sessionStorage.setItem(
      `motify_promotion_dismissed:${promotionBanner.id}`,
      "true",
    );
    promotionBanner = null;
  }

  /**
   * Mounts a footage edit: its project files are written from it and the film
   * is rebuilt on the same runtime, keeping the playhead where it was.
   */
  async function mountFootage(edit: FootageEdit): Promise<void> {
    const built = footageFiles(edit, cloudProject?.id ?? "footage");
    cloudFiles = built.files;
    const time = snapshot.time;
    const sequence = ++footageMountSequence;
    footageLoading = true;
    try {
      await Promise.all(
        footageCards(edit).flatMap(({ card }) =>
          card.film?.state === "ready"
            ? [loadCardFilm(card.film.projectId).catch(() => false)]
            : [],
        ),
      );
      const hydrated = await hydrateCloudAssetTokens(
        combineCompositionSource(built.files),
      );
      if (sequence !== footageMountSequence) {
        hydrated.objectUrls.forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      assetObjectUrls.forEach((url) => URL.revokeObjectURL(url));
      assetObjectUrls = hydrated.objectUrls;
      mountComposition(
        createDynamicComposition(hydrated.source, built.files["timeline.js"], {
          id: cloudProject?.id ?? "footage",
          title: edit.title ?? cloudProject?.name ?? "Footage edit",
          width: built.width,
          height: built.height,
          fps: built.fps,
          duration: built.duration,
          scenes: [],
        }),
      );
      runtime?.seek(Math.max(0, Math.min(time, built.duration - 0.01)));
    } catch (error) {
      // The edit is already applied and saving; only the preview failed to load.
      console.error("[Footage] preview failed to load", error);
      if (sequence === footageMountSequence)
        showNotice(
          `The preview could not load: ${error instanceof Error ? error.message : "unknown error"}. Your edit is saved.`,
          6000,
        );
    } finally {
      if (sequence === footageMountSequence) footageLoading = false;
    }
  }

  // When a clip finishes being prepared, the preview switches to the server's copy
  // (and shows clips the browser could not play from the file itself).
  let footageReadyKey = "";
  $: footageReadyNow = footageEdit
    ? footageEdit.clips
        .filter((clip) => $clipStatuses[clip.assetId]?.status === "ready")
        .map((clip) => clip.assetId)
        .sort()
        .join(",")
    : "";
  $: if (footageMode && footageEdit && footageReadyNow !== footageReadyKey) {
    const changed = footageReadyKey !== "" || footageReadyNow !== "";
    footageReadyKey = footageReadyNow;
    if (changed && !exporting) void mountFootage(footageEdit);
  }

  /**
   * Motify's generator makes each card (all without a film, or the ones named):
   * it runs on the server, the template card stands in, and the poller below
   * swaps the generated film in when it is ready.
   */
  /**
   * Every card in the edit, cut in or over talk, with how long it plays and,
   * over talk, the corner the speaker's bubble sits in in front of it.
   */
  function footageCards(edit: FootageEdit): Array<{
    id: string;
    card: FootageCard;
    seconds: number;
    speaker?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  }> {
    return [
      ...edit.segments.flatMap((segment) =>
        segment.card
          ? [
              {
                id: segment.id,
                card: segment.card,
                seconds: segment.out - segment.in,
              },
            ]
          : [],
      ),
      ...(edit.cutaways ?? []).flatMap((cut) => {
        if (!cut.card) return [];
        const box = cut.speaker?.front ? cut.speaker : undefined;
        const speaker = box
          ? (`${box.y + box.h / 2 < 0.5 ? "top" : "bottom"}-${box.x + box.w / 2 < 0.5 ? "left" : "right"}` as const)
          : undefined;
        return [
          {
            id: cut.id,
            card: cut.card,
            seconds: cut.duration,
            ...(speaker ? { speaker } : {}),
          },
        ];
      }),
    ];
  }

  /**
   * The edit with each named card changed. A card cut in may also change its
   * length (`seconds`); one over talk keeps the moment it covers.
   */
  function withCards(
    edit: FootageEdit,
    changes: Map<
      string,
      (card: FootageCard) => { card: FootageCard; seconds?: number }
    >,
  ): FootageEdit {
    return {
      ...edit,
      segments: edit.segments.map((segment) => {
        const change = segment.card ? changes.get(segment.id) : undefined;
        if (!change || !segment.card) return segment;
        const { card, seconds } = change(segment.card);
        return seconds
          ? { ...segment, card, in: 0, out: Math.round(seconds * 1000) / 1000 }
          : { ...segment, card };
      }),
      cutaways: (edit.cutaways ?? []).map((cut) => {
        const change = cut.card ? changes.get(cut.id) : undefined;
        return change && cut.card
          ? { ...cut, card: change(cut.card).card }
          : cut;
      }),
    };
  }

  /**
   * Starts Motify's generator on each card (all without a film, or the ones
   * named) and returns the edit with those cards marked as being made, so the
   * preview shows a "generating" placeholder in their place, never a stand-in
   * card that changes later. The poller below swaps each film in when ready.
   * A card whose job could not start keeps its simple card.
   */
  async function startCardFilms(
    edit: FootageEdit,
    projectId: string,
    ids?: string[],
    assetIds: string[] = [],
  ): Promise<FootageEdit> {
    // Charts are drawn by the editor itself, their line on the speaker's numbers: generated only when asked for by name.
    const targets = footageCards(edit).filter(({ id, card }) =>
      ids
        ? ids.includes(id)
        : !drawnCard(card) && (!card.film || card.film.state === "failed"),
    );
    if (targets.length === 0) return edit;
    const started = await Promise.all(
      targets.map(async ({ id, card, seconds, speaker }) => {
        try {
          const filmId = await startMotionCard(projectId, {
            format: edit.format,
            seconds: Math.max(1.5, Math.min(8, seconds)),
            ...(edit.brief ? { brief: edit.brief } : {}),
            ...(edit.direction?.look ? { look: edit.direction.look } : {}),
            // The director's own idea for this card, its words that land, its look and where the speaker sits.
            ...(card.treatment ? { treatment: card.treatment } : {}),
            ...(card.mark ? { mark: card.mark } : {}),
            theme: card.theme,
            ...(speaker ? { speaker } : {}),
            card: {
              title: card.title,
              ...(card.eyebrow ? { eyebrow: card.eyebrow } : {}),
              ...(card.label ? { label: card.label } : {}),
              ...(card.big ? { big: card.big } : {}),
              ...(card.items?.length ? { items: card.items } : {}),
            },
            ...(assetIds.length > 0 ? { assetIds } : {}),
          });
          return [id, filmId] as const;
        } catch (error) {
          showNotice(
            error instanceof Error
              ? error.message
              : "A motion card could not be started.",
            6000,
          );
          return null;
        }
      }),
    );
    const byId = new Map(started.flatMap((entry) => (entry ? [entry] : [])));
    if (byId.size === 0) return edit;
    return withCards(
      edit,
      new Map(
        [...byId].map(([id, filmId]) => [
          id,
          (card: FootageCard) => ({
            card: {
              ...card,
              film: { projectId: filmId, state: "generating" as const },
            },
          }),
        ]),
      ),
    );
  }

  /** Remakes the named cards in the open edit (the panel's "Make another"). */
  async function generateMotionCards(ids: string[]): Promise<void> {
    const project = cloudProject;
    if (!footageEdit || !project) return;
    const next = await startCardFilms(footageEdit, project.id, ids);
    if (next !== footageEdit && cloudProject?.id === project.id)
      await applyFootageEdit(next, "");
  }

  /** Cards being generated, followed until each is ready or failed. */
  let cardPoll: ReturnType<typeof setInterval> | null = null;
  $: footageGeneratingCards = footageEdit
    ? footageCards(footageEdit).filter(
        ({ card }) => card.film?.state === "generating",
      ).length
    : 0;
  $: if (footageGeneratingCards > 0 && !cardPoll) {
    cardPoll = setInterval(() => void pollMotionCards(), 5000);
  } else if (footageGeneratingCards === 0 && cardPoll) {
    clearInterval(cardPoll);
    cardPoll = null;
  }

  async function pollMotionCards(): Promise<void> {
    const edit = footageEdit;
    if (!edit) return;
    const changes = new Map<
      string,
      (card: FootageCard) => { card: FootageCard; seconds?: number }
    >();
    for (const { id, card } of footageCards(edit)) {
      const film = card.film;
      if (film?.state !== "generating") continue;
      try {
        const status = await motionCardStatus(film.projectId);
        if (status.status === "ready" && status.film) {
          await registerCardFilm(film.projectId, status.film.html);
          const duration = status.film.duration;
          // A ready card cut in runs as long as its film, within a card's limits.
          changes.set(id, (current) => ({
            card: {
              ...current,
              film: {
                ...film,
                state: "ready",
                ...(duration ? { duration } : {}),
              },
            },
            ...(duration
              ? { seconds: Math.max(1.5, Math.min(8, duration)) }
              : {}),
          }));
        } else if (status.status === "failed") {
          changes.set(id, (current) => ({
            card: { ...current, film: { ...film, state: "failed" } },
          }));
          showNotice(
            status.error
              ? `A motion card failed: ${status.error}`
              : "A motion card failed; its simple card stays.",
            6000,
          );
        }
      } catch {
        // One missed look; the next poll asks again.
      }
    }
    if (changes.size === 0 || !footageEdit) return;
    void refreshCredits();
    await applyFootageEdit(withCards(footageEdit, changes), "");
  }

  /** A change to the edit: kept for Undo (unless `label` is empty), shown, then saved. */
  async function applyFootageEdit(
    next: FootageEdit,
    label: string,
  ): Promise<void> {
    const current = footageEdit;
    if (label && current) {
      footagePast = [...footagePast.slice(-59), current];
      footageFuture = [];
    }
    // The edit takes effect and starts saving at once; the preview catches up.
    const mounted = mountFootage(next);
    pruneFootageSelection(next);
    scheduleSourceSave();
    await mounted;
  }

  async function undoFootage(): Promise<void> {
    const previous = footagePast[footagePast.length - 1];
    if (!previous || !footageEdit) return;
    footagePast = footagePast.slice(0, -1);
    footageFuture = [footageEdit, ...footageFuture];
    await mountFootage(previous);
    pruneFootageSelection(previous);
    scheduleSourceSave();
  }

  async function redoFootage(): Promise<void> {
    const next = footageFuture[0];
    if (!next || !footageEdit) return;
    footageFuture = footageFuture.slice(1);
    footagePast = [...footagePast, footageEdit];
    await mountFootage(next);
    pruneFootageSelection(next);
    scheduleSourceSave();
  }

  /**
   * Edits (footage cuts and hand edits alike) save themselves shortly after
   * the last change, as one revision.
   */
  function scheduleSourceSave(): void {
    sourceDirty = true;
    if (footageSaveTimer) clearTimeout(footageSaveTimer);
    footageSaveTimer = setTimeout(() => void saveSourceInBackground(), 1200);
  }

  async function saveSourceInBackground(): Promise<void> {
    footageSaveTimer = null;
    if (footageSaving) {
      await footageSaving;
      if (sourceDirty) scheduleSourceSave();
      return;
    }
    const project = cloudProject;
    if (!project) return;
    // A generation or restore is replacing the source and moves the revision.
    if ($generationStore.isActive) {
      scheduleSourceSave();
      return;
    }
    const files = { ...cloudFiles };
    footageSaving = (async () => {
      try {
        // Saved directly, not through the gallery: its save remounts the
        // film, which would throw the playhead back to the start on every edit.
        const saved = await new ProjectsApi().saveSource(project.id, {
          revision: project.revision,
          files,
        });
        if (cloudProject?.id === project.id) cloudProject = saved.project;
        cloudProjects?.setFiles(files);
        await cloudProjects?.registerActiveProject(saved.project);
        if (
          cloudFiles["timeline.js"] === files["timeline.js"] &&
          cloudFiles["composition.html"] === files["composition.html"]
        )
          sourceDirty = false;
      } catch (error) {
        showNotice(
          error instanceof Error
            ? `Not saved: ${error.message}`
            : "Your edit could not be saved.",
        );
      }
    })();
    await footageSaving;
    footageSaving = null;
  }

  /** Whether a request failed because the account could not pay for it. */
  function outOfCredits(error: unknown): boolean {
    return (
      (error instanceof CloudApiError || error instanceof ApiRequestError) &&
      (error.code === "INSUFFICIENT_CREDITS" || error.status === 402)
    );
  }

  /**
   * True, with the paywall up, when the balance cannot pay for an AI request.
   * Checked before anything is sent, so nobody waits through a cut that was
   * never going to run.
   */
  function blockedByCredits(reason: "cut" | "edit"): boolean {
    if (!cannotAfford(get(creditBalance), get(creditEstimate))) return false;
    captureEvent("ai edit blocked by credits", { reason });
    promptOutOfCredits(reason);
    return true;
  }

  /** What the chat says when the AI was asked for something the balance cannot pay for. */
  const NO_CREDITS_REPLY =
    "That needs credits, and you’re out. Everything else in the editor is free: trim, split, captions, B-roll and export. Upgrade any time and I’ll do it for you.";

  async function runFootageCut(
    options: FootageCutOptions,
    /** What the person said, when it is not the brief (an answer to a question). */
    said?: string,
  ): Promise<void> {
    if (!footageEdit || !cloudProject || footageBusy) return;
    if (blockedByCredits("cut")) return;
    footageBusy = true;
    footageCutQuestion = null;
    footageWork = { mode: "cut", instruction: "" };
    footageActivity = "Watching and listening to your clips";
    const projectId = cloudProject.id;
    assistantMessages = [
      ...assistantMessages,
      {
        role: "user",
        text: said ?? (options.brief.trim() || "Cut my video"),
      },
    ];
    try {
      const pending = footageEdit.clips.map((clip) => clip.assetId);
      await whenClipsReady(pending);
      // Clip lengths were corrected as they were read: cut the latest edit.
      const base = footageEdit;
      if (!base || cloudProject?.id !== projectId) return;
      footageActivity = "Cutting your video";
      const { assetIds = [], ...settings } = options;
      const result = await roughCut(projectId, {
        edit: { ...base, brief: options.brief },
        ...settings,
        ...(assetIds.length > 0 ? { assetIds } : {}),
        model: generationModel,
      });
      if (result.question) {
        // Nothing was cut or charged: the answer goes back to this cut.
        footageCutQuestion = { options, question: result.summary };
        assistantMessages = [
          ...assistantMessages,
          {
            role: "assistant",
            text: result.summary,
            ...(result.choices?.length ? { choices: result.choices } : {}),
          },
        ];
        return;
      }
      // The cut's cards are made by Motify's generator, with the pictures given for it;
      // they show as "generating" until each is ready.
      footageActivity = "Starting the motion graphics";
      const cut = await startCardFilms(
        result.edit,
        projectId,
        undefined,
        assetIds,
      );
      await applyFootageEdit(cut, "AI cut");
      runtime?.seek(0);
      assistantMessages = [
        ...assistantMessages,
        {
          role: "assistant",
          text: result.summary || "Your first cut is ready.",
          ...(result.credits ? { credits: result.credits.charged } : {}),
        },
      ];
      if (result.credits) void refreshCredits();
    } catch (error) {
      if (outOfCredits(error)) {
        promptOutOfCredits("cut");
        void refreshCredits();
      }
      assistantMessages = [
        ...assistantMessages,
        {
          role: "assistant",
          text: outOfCredits(error)
            ? NO_CREDITS_REPLY
            : error instanceof Error
              ? error.message
              : "The cut could not be made.",
        },
      ];
    } finally {
      footageBusy = false;
    }
  }

  async function runFootageInstruction(
    instruction: string,
    assetIds: string[] = [],
  ): Promise<void> {
    if (!footageEdit || !cloudProject || footageBusy) return;
    // An answer to the question asked before the first cut makes that cut.
    const cutAsked = footageCutQuestion;
    if (cutAsked) {
      const { options } = cutAsked;
      void runFootageCut(
        {
          ...options,
          brief:
            `${options.brief.trim()}\nANSWERED: ${cutAsked.question.slice(0, 300)} → ${instruction}`.slice(
              0,
              2000,
            ),
          assetIds: [...(options.assetIds ?? []), ...assetIds].slice(0, 6),
        },
        instruction,
      );
      return;
    }
    if (blockedByCredits("edit")) {
      // What they asked stays in the chat, so it is there when they come back.
      assistantMessages = [
        ...assistantMessages,
        { role: "user", text: instruction },
        { role: "assistant", text: NO_CREDITS_REPLY },
      ];
      return;
    }
    footageBusy = true;
    footageWork = { mode: "edit", instruction };
    footageActivity = "Editing";
    // An instruction given with a selection is about those parts only.
    const edit = footageEdit;
    const focus: InstructionFocus = {
      // B-roll is described with the segments, so its ids travel with them.
      segmentIds: footageSelection.filter(
        (id) =>
          edit.segments.some((item) => item.id === id) ||
          (edit.cutaways ?? []).some((item) => item.id === id),
      ),
      titleIds: footageSelection.filter((id) =>
        edit.titles.some((item) => item.id === id),
      ),
      cueIds: footageSelection.filter((id) =>
        edit.captions.cues.some((item) => item.id === id),
      ),
    };
    const scoped = footageSelectionChips.length > 0;
    assistantMessages = [
      ...assistantMessages,
      {
        role: "user",
        text: scoped
          ? `${instruction}\n— about: ${footageSelectionChips.map((chip) => chip.label).join(", ")}`
          : instruction,
      },
    ];
    // An answer to the AI's question goes back with what it was asked to do.
    const asked = footageQuestion;
    footageQuestion = null;
    const sent = asked
      ? `${asked.instruction.slice(0, 1400)}\nANSWERED: ${asked.question.slice(0, 300)} → ${instruction}`.slice(
          0,
          2000,
        )
      : instruction;
    try {
      await whenClipsReady(edit.clips.map((clip) => clip.assetId));
      const result = await editByInstruction(
        cloudProject.id,
        edit,
        sent,
        scoped ? focus : undefined,
        assetIds,
        generationModel,
      );
      if (result.question) {
        // Nothing changed and nothing was charged: just the question.
        footageQuestion = { instruction: sent, question: result.summary };
        assistantMessages = [
          ...assistantMessages,
          {
            role: "assistant",
            text: result.summary,
            ...(result.choices?.length ? { choices: result.choices } : {}),
          },
        ];
        return;
      }
      // Cards the instruction added are made by Motify's generator, with any attached pictures.
      const changed = await startCardFilms(
        result.edit,
        cloudProject.id,
        undefined,
        assetIds,
      );
      await applyFootageEdit(changed, instruction.slice(0, 40));
      assistantMessages = [
        ...assistantMessages,
        {
          role: "assistant",
          text: `${result.summary || "Done."} (Undo with Ctrl+Z.)`,
          ...(result.credits ? { credits: result.credits.charged } : {}),
        },
      ];
      if (result.credits) void refreshCredits();
    } catch (error) {
      if (outOfCredits(error)) {
        promptOutOfCredits("edit");
        void refreshCredits();
      }
      const message = outOfCredits(error)
        ? NO_CREDITS_REPLY
        : error instanceof Error
          ? error.message
          : "That change could not be made.";
      assistantMessages = [
        ...assistantMessages,
        { role: "assistant", text: message },
      ];
    } finally {
      footageBusy = false;
    }
  }

  /**
   * The start page's result: a project holding the clips, opened in the
   * editor. With `ai` the first cut is made before it opens, so the editor
   * never shows a half-read video. Without it, or when the balance cannot pay
   * for a cut, the clips open end to end with free captions from what was
   * said, ready to edit by hand. With no clips at all it opens empty, and
   * clips are dragged in later. `onProgress` tells the start page which step
   * it is on.
   */
  async function createFootageProject(
    input: {
      clips: FootageClip[];
      /** The person's own files, played until the server's copies are ready. */
      localFiles?: Record<string, File>;
      /** What the AI is told: their words, with the kind of video ahead of them. */
      brief: string;
      /** Their own words, as they typed them, for the chat and the project's name. */
      said?: string;
      /** The project's name; from their words when absent. */
      name?: string;
      /** Make the first cut with the AI; false opens the clips to edit by hand. */
      ai?: boolean;
      seconds: number | null;
      format: FootageFormat;
      captionLanguage: string;
      music: boolean;
      voiceover: boolean;
      pictures: string[];
      captionLook?: string;
    },
    onProgress: (step: "clips" | "cut" | "open") => void = () => undefined,
  ): Promise<void> {
    if (!workspaceId) throw new Error("Sign in to make a video.");
    for (const [assetId, file] of Object.entries(input.localFiles ?? {}))
      seedLocalClip(assetId, file);
    const said = (input.said ?? input.brief).trim();
    const wantsAi = input.ai !== false && input.clips.length > 0;
    // Short of credits, the paywall says so now; the clips still open, free to edit.
    const short =
      wantsAi && cannotAfford(get(creditBalance), get(creditEstimate));
    let useAi = wantsAi && !short;

    onProgress("clips");
    await whenClipsReady(input.clips.map((clip) => clip.assetId));
    // What the server read is the truth about each clip's length and sound.
    const statuses = get(clipStatuses);
    const clips = input.clips.map((clip) => {
      const media = statuses[clip.assetId]?.media;
      return media
        ? {
            ...clip,
            duration: media.durationMs / 1000,
            width: media.width,
            height: media.height,
            hasAudio: media.hasAudio,
          }
        : clip;
    });
    const blank = emptyEdit(input.format);
    // The Brand Kit's colour leads the captions and graphics; without one the
    // AI picks a colour from the footage itself.
    const brandColors =
      selectedBrand !== null && brand && brand.revision > 0
        ? brand.dna.visual.colors
        : [];
    const brandAccent = (["accent", "primary", "secondary"] as const)
      .map((role) => brandColors.find((color) => color.role === role)?.hex)
      .find((hex) => hex && /^#[0-9a-f]{6}$/i.test(hex));
    const look = (() => {
      try {
        return input.captionLook
          ? (JSON.parse(input.captionLook) as Partial<FootageEdit["captions"]>)
          : {};
      } catch {
        return {};
      }
    })();
    let edit: FootageEdit = {
      ...blank,
      ...(brandAccent
        ? { theme: { ...blank.theme, accent: brandAccent } }
        : {}),
      brief: input.brief,
      captions: {
        ...blank.captions,
        ...(look.style ? { style: look.style } : {}),
        ...(look.animation ? { animation: look.animation } : {}),
        ...(input.captionLanguage === "none" ? { enabled: false } : {}),
      },
      ...(brandName && brandName !== "Your brand"
        ? { business: brandName.slice(0, 120) }
        : {}),
    };
    for (const clip of clips) edit = addClip(edit, clip);
    for (const clip of clips) edit = appendClip(edit, clip.assetId);
    /** Captions from what each clip says: free, and what a hand edit starts with. */
    const freeCaptions = (from: FootageEdit): FootageEdit =>
      input.captionLanguage === "none"
        ? from
        : withTranscriptCaptions(
            from,
            Object.fromEntries(
              clips.map((clip) => [
                clip.assetId,
                statuses[clip.assetId]?.transcript,
              ]),
            ),
          );

    onProgress(useAi ? "cut" : "open");
    const name =
      input.name?.trim().slice(0, 60) ||
      said.split("\n")[0]?.trim().slice(0, 60) ||
      (clips[0]
        ? clips[0].name.replace(/\.[a-z0-9]+$/i, "").slice(0, 60)
        : "") ||
      "Untitled video";
    const built = footageFiles(edit);
    const created = await new ProjectsApi().createProject(workspaceId, {
      name,
      width: built.width,
      height: built.height,
      fps: built.fps,
      duration: built.duration,
      files: built.files,
    });
    let summary = "";
    let charged: number | undefined;
    let choices: string[] | undefined;
    const cutOptions: FootageCutOptions = {
      brief: input.brief,
      seconds: input.seconds,
      captionLanguage: input.captionLanguage,
      music: input.music,
      voiceover: input.voiceover,
      ...(input.pictures.length > 0 ? { assetIds: input.pictures } : {}),
      ...(input.captionLook ? { captionLook: input.captionLook } : {}),
    };
    footageCutQuestion = null;
    if (useAi) {
      try {
        const result = await roughCut(created.id, {
          edit: { ...edit, brief: input.brief },
          brief: input.brief,
          seconds: input.seconds,
          captionLanguage: input.captionLanguage,
          music: input.music,
          voiceover: input.voiceover,
          ...(input.pictures.length > 0 ? { assetIds: input.pictures } : {}),
          ...(input.captionLook ? { captionLook: input.captionLook } : {}),
          model: generationModel,
        });
        summary = result.summary;
        if (result.question) {
          // The AI asks how to cut it first: the clips open uncut and the answer makes the cut.
          footageCutQuestion = {
            options: cutOptions,
            question: result.summary,
          };
          choices = result.choices;
        } else {
          // The editor opens with its motion graphics already being made, shown as such.
          edit = await startCardFilms(
            result.edit,
            created.id,
            undefined,
            input.pictures,
          );
          charged = result.credits?.charged;
        }
        if (result.credits) void refreshCredits();
      } catch (error) {
        useAi = false;
        if (outOfCredits(error)) {
          void refreshCredits();
          summary = "";
        } else {
          // The clips still open, end to end, and the chat says what went wrong.
          summary = `The first cut could not be made (${error instanceof Error ? error.message.replace(/\.+$/, "") : "unknown error"}). Your clips are on the timeline; ask again here, or edit by hand.`;
        }
        if (outOfCredits(error)) promptOutOfCredits("cut");
      }
    }
    if (!useAi) edit = freeCaptions(edit);
    if (short) promptOutOfCredits("cut");

    onProgress("open");
    cloudProject = created;
    backendGenerationProjectId = created.id;
    projectStarted = true;
    page = null;
    cloudFiles = footageFiles(edit, created.id).files;
    setProjectRoute(created.id, false, true);
    void cloudProjects?.registerActiveProject(created);
    const handOpening =
      clips.length === 0
        ? "Hi! I can cut your clips, drop the pauses, add captions and B-roll. Ask me anything, or edit by hand, which is always free."
        : wantsAi && !useAi && !summary
          ? `Your ${clips.length === 1 ? "clip is" : `${clips.length} clips are`} on the timeline with captions. Trim, split and export for free, or upgrade and I’ll cut it for you.`
          : `Your ${clips.length === 1 ? "clip is" : `${clips.length} clips are`} on the timeline${edit.captions.cues.length > 0 ? ", captioned" : ""}. Edit by hand, or tell me what to change.`;
    assistantMessages = [
      ...(said ? [{ role: "user" as const, text: said }] : []),
      {
        role: "assistant",
        text: summary || (useAi ? "Your first cut is ready." : handOpening),
        ...(charged ? { credits: charged } : {}),
        ...(choices?.length ? { choices } : {}),
      },
    ];
    footageReadyKey = edit.clips
      .map((clip) => clip.assetId)
      .sort()
      .join(",");
    const mounted = mountFootage(edit);
    scheduleSourceSave();
    captureEvent("footage project created", {
      clips: input.clips.length,
      seconds: input.seconds ?? "auto",
      format: input.format,
      ai: useAi,
      ai_wanted: wantsAi,
      out_of_credits: short,
    });
    await mounted;
  }

  // ---- PSD to Video: a Photoshop design as a film of its own layers (src/psd) ----

  /**
   * Uploads the design's layer images, saves it as a project of ordinary
   * Motify source and opens it in the editor, where every layer is an
   * editable element. With `animate`, Tiffy then writes its motion.
   */
  /** PSD to Video's loading page over the editor while its design is animated. */
  let psdGenerating: { name: string; layers: string[] } | null = null;

  async function createPsdProject(
    input: { document: PsdDocument; seconds: number; instructions: string },
    onProgress: (progress: PsdImportProgress) => void,
  ): Promise<void> {
    if (!workspaceId) throw new Error("Sign in to import a PSD.");
    const pixelLayers = flattenLayers(input.document.layers).filter(
      (layer) => drawsPixels(layer) && layer.canvas,
    );
    const total = pixelLayers.length;
    const sources = new Map<string, string>();
    const failed: string[] = [];
    let next = 0;
    let done = 0;
    onProgress({ step: "upload", done, total });
    const worker = async (): Promise<void> => {
      while (next < total) {
        const layer = pixelLayers[next++]!;
        try {
          const assetId = await uploadAsset(workspaceId, await layerPng(layer));
          sources.set(layer.id, `motify-asset://${assetId}`);
        } catch {
          failed.push(layer.name);
        } finally {
          done += 1;
          onProgress({ step: "upload", done, total });
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(UPLOAD_CONCURRENCY, total) }, worker),
    );
    // A design with holes in it is not the design. Uploads already made are
    // recognised by their bytes, so trying again only sends what is missing.
    if (failed.length > 0) {
      throw new Error(
        `${failed.length} layer${failed.length === 1 ? "" : "s"} could not be uploaded (${failed.slice(0, 3).join(", ")}${failed.length > 3 ? "…" : ""}). Check your connection and try again.`,
      );
    }

    onProgress({ step: "open", done, total });
    const project = buildPsdProject(input.document, sources, {
      duration: input.seconds,
    });
    const created = await new ProjectsApi().createProject(workspaceId, {
      name: input.document.name.slice(0, 120),
      width: project.width,
      height: project.height,
      fps: project.fps,
      duration: project.duration,
      scenes: project.scenes,
      files: project.files,
    });
    // The PSD page's steps carry on over the editor until the video is ready.
    psdGenerating = {
      name: input.document.name,
      layers: flattenLayers([...input.document.layers].reverse())
        .filter((layer) => layer.kind !== "group")
        .map((layer) => layer.name),
    };
    cloudProject = created;
    backendGenerationProjectId = created.id;
    projectStarted = true;
    page = null;
    cloudFiles = project.files;
    cloudProjects?.setFiles(cloudFiles);
    setProjectRoute(created.id);
    void cloudProjects?.registerActiveProject(created);
    try {
      // The editor's preview replaces the PSD page before the design mounts in it.
      await tick();
      await mountSavedProject(created, project.files);
    } catch (failure) {
      psdGenerating = null;
      throw failure;
    }
    const layerCount = flattenLayers(input.document.layers).length;
    assistantMessages = [
      {
        role: "assistant",
        text: `Imported ${input.document.name} with its ${layerCount} layer${layerCount === 1 ? "" : "s"} where Photoshop placed them. Select any layer to move or edit it, or tell me how it should move.`,
      },
    ];
    scheduleDraftSave();
    captureEvent("psd project created", {
      layers: layerCount,
      width: project.width,
      height: project.height,
    });
    try {
      await animatePsd(input.seconds, input.instructions);
    } finally {
      // Done or failed, the editor shows it: the video, or the error to retry.
      psdGenerating = null;
    }
  }

  /**
   * Asks Tiffy to animate the open PSD design's layers. The backend writes the
   * brief from the psd-to-video tool. Like the guided tools' guideMessage, the
   * person's own words follow a blank line, so the backend reads them as
   * theirs and they lead over its default request.
   */
  function animatePsd(
    seconds = Math.round(activeComposition.duration),
    instructions = "",
  ): Promise<void> {
    const length = Math.min(
      maxFilmSeconds ?? 60,
      60,
      Math.max(5, Number.isFinite(seconds) ? seconds : 8),
    );
    const words = instructions.trim();
    const message = words
      ? `Animate my Photoshop layers\n\n${words}`
      : "Animate my Photoshop layers";
    return submitAssistant(new SubmitEvent("submit"), {
      text: message,
      prompt: message,
      tool: { id: "psd-to-video", seconds: length, language: "en" },
    });
  }

  async function saveSource(): Promise<void> {
    if (!hasEditorProject) return;
    if (mode === "local") {
      const saved = await saveLocalProject(cloudFiles);
      showNotice(saved ? "Saved local project." : "No local project is open.");
    } else {
      cloudProjects.setFiles(cloudFiles);
      await cloudProjects.saveActive();
      sourceDirty = false;
      captureEvent("project saved", { has_cloud_project: !!cloudProject });
    }
    scheduleDraftSave();
  }

  function persistSourceOverride(id: string, patch: ElementOverride): void {
    const documentSource = new DOMParser().parseFromString(
      cloudFiles["composition.html"],
      "text/html",
    );
    const template = documentSource.querySelector("template");
    const scope: ParentNode = template?.content ?? documentSource;
    const escapedId =
      typeof globalThis.CSS?.escape === "function"
        ? globalThis.CSS.escape(id)
        : id.replace(/["'\\]/g, "\\$&");
    const element = scope.querySelector<HTMLElement>(
      `[data-edit="${escapedId}"], [data-motionly-id="${escapedId}"], #${escapedId}`,
    );
    if (!element) return;

    const textTarget =
      editorGroupTextTarget(readEditorGroup(id, element)) ?? element;

    const merged: ElementOverride = {
      ...(runtime?.getOverride(id) ?? {}),
      ...patch,
    };

    if (merged.text !== undefined) element.textContent = merged.text;
    if (merged.x !== undefined || merged.y !== undefined) {
      element.style.translate = `${merged.x ?? 0}px ${merged.y ?? 0}px`;
    }
    if (merged.scale !== undefined) element.style.scale = String(merged.scale);
    if (merged.rotation !== undefined)
      element.style.rotate = `${merged.rotation}deg`;
    if (merged.opacity !== undefined)
      element.style.opacity = String(merged.opacity);
    if (merged.color !== undefined) {
      textTarget.style.color = merged.color;
      textTarget.style.webkitTextFillColor = merged.color;
    }
    if (merged.backgroundColor !== undefined) {
      element.style.backgroundColor = merged.backgroundColor;
      if (textTarget !== element && merged.backgroundColor === "transparent") {
        textTarget.style.backgroundColor = "transparent";
      }
    }
    if (merged.fill !== undefined) element.style.fill = merged.fill;
    if (merged.stroke !== undefined) element.style.stroke = merged.stroke;
    if (merged.fontSize !== undefined)
      textTarget.style.fontSize = `${merged.fontSize}px`;
    if (merged.fontFamily !== undefined)
      textTarget.style.fontFamily = merged.fontFamily;
    if (merged.fontWeight !== undefined)
      textTarget.style.fontWeight = merged.fontWeight;
    if (merged.fontStyle !== undefined)
      textTarget.style.fontStyle = merged.fontStyle;
    if (merged.textAlign !== undefined)
      textTarget.style.textAlign = merged.textAlign;
    if (merged.letterSpacing !== undefined)
      textTarget.style.letterSpacing = `${merged.letterSpacing}px`;
    if (merged.lineHeight !== undefined)
      textTarget.style.lineHeight = `${merged.lineHeight}px`;
    if (merged.borderRadius !== undefined)
      element.style.borderRadius = `${merged.borderRadius}px`;
    if (merged.hidden !== undefined)
      element.style.visibility = merged.hidden ? "hidden" : "";

    cloudFiles = {
      ...cloudFiles,
      "composition.html":
        template?.outerHTML ?? documentSource.body.innerHTML.trim(),
    };
    cloudProjects?.setFiles(cloudFiles);
    scheduleDraftSave();
    if (cloudProject) scheduleSourceSave();
    else sourceDirty = true;
  }

  async function handleCloudProjectChange(
    event: CustomEvent<{
      project: ProjectSummary | null;
      files: ProjectSourceFiles;
    }>,
  ): Promise<void> {
    cloudProject = event.detail.project;
    // A video uses Brand DNA only when someone picked it for that video.
    selectedBrand =
      cloudProject?.brandSelection && cloudProject.brandSelection !== "none"
        ? cloudProject.brandSelection
        : null;
    void loadBrand();
    backendGenerationProjectId = cloudProject?.id ?? "";
    cloudFiles = event.detail.files;
    if (cloudProject) {
      page = null;
      await mountSavedProject(cloudProject, cloudFiles);
      setProjectRoute(cloudProject.id);
    } else {
      clearProjectRoute();
    }
  }

  function handleOpenFile(event: Event): void {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file)
      showNotice(
        `${file.name} selected. Add it to src/compositions/presets to preview it.`,
      );
    fileInput.value = "";
  }

  let exportStatus = "";
  let exportDialogOpen = false;
  let exportProgress = 0;
  let exportEta: number | undefined;
  let exportResult: ExportHistoryItem | null = null;
  let exportHistory: ExportHistoryItem[] = [];
  let exportAbort: AbortController | undefined;
  let exportPreviewCanvas: HTMLCanvasElement | null = null;
  let exportSupport: { video: boolean; mp4: boolean; webm: boolean } | null =
    null;
  let exportHistoryId = 0;
  const EXPORT_HISTORY_LIMIT = 3;

  $: exportScene =
    activeComposition.scenes.find((scene) => scene.id === snapshot.sceneId) ??
    null;

  async function openExportDialog(): Promise<void> {
    if (!hasEditorProject || !runtime) return;
    exportResult = null;
    exportDialogOpen = true;
    // The plan decides the options on offer, so read it before they render.
    void refreshActivePlan();
    if (!exportSupport) {
      const { detectExportSupport } = await import("../composition/exporter");
      exportSupport = await detectExportSupport();
    }
  }

  function closeExportDialog(): void {
    if (exporting) return;
    exportDialogOpen = false;
    exportResult = null;
    leaveVersionPreview();
  }

  function cancelExport(): void {
    exportAbort?.abort();
  }

  function downloadExportItem(item: ExportHistoryItem): void {
    const anchor = document.createElement("a");
    anchor.href = item.url;
    anchor.download = item.name;
    anchor.click();
  }

  function recordExport(
    blob: Blob,
    extension: string,
    detail: string,
    filename: string,
  ): ExportHistoryItem {
    const item: ExportHistoryItem = {
      id: ++exportHistoryId,
      name: `${exportFileBase(filename, activeComposition.title)}.${extension}`,
      url: URL.createObjectURL(blob),
      bytes: blob.size,
      detail,
    };
    const kept = [item, ...exportHistory];
    for (const dropped of kept.slice(EXPORT_HISTORY_LIMIT))
      URL.revokeObjectURL(dropped.url);
    exportHistory = kept.slice(0, EXPORT_HISTORY_LIMIT);
    return item;
  }

  function drawExportPreview(frame: HTMLCanvasElement): void {
    const target = exportPreviewCanvas;
    const context = target?.getContext("2d");
    if (target && context)
      context.drawImage(frame, 0, 0, target.width, target.height);
  }

  async function startExport(settings: ExportSettings): Promise<void> {
    if (!hasEditorProject || !runtime || exporting) return;
    if (footageEdit && footageGeneratingCards > 0) {
      showNotice(
        footageGeneratingCards === 1
          ? "Motify is still making a motion graphic. Export once it is ready."
          : `Motify is still making ${footageGeneratingCards} motion graphics. Export once they are ready.`,
        6000,
      );
      return;
    }
    exporting = true;
    exportProgress = 0;
    exportEta = undefined;
    exportAbort = new AbortController();
    try {
      // The plan is re-read here, so a subscription that just started or
      // lapsed decides this export.
      exportStatus = "Checking plan...";
      await refreshActivePlan();
      if (wantsReframe && !runtime.hasReframeTrack) {
        exportStatus = "Framing for the canvas...";
        await ensureReframe();
      }
      // Watermarking is disabled for every plan.
      const includeWatermark = false;
      const height = Math.min(settings.height, maxExportHeight);
      exportStatus = "Initializing export...";
      // The encoder loads on the first export, not with the editor.
      const { exportPng, exportVideo } =
        await import("../composition/exporter");
      const size = outputSize(canvasView.width, canvasView.height, height);
      let item: ExportHistoryItem;
      if (settings.format === "png") {
        const blob = await exportPng(runtime, size.scale, includeWatermark);
        item = recordExport(
          blob,
          "png",
          `${size.width}×${size.height} PNG`,
          settings.filename,
        );
      } else {
        const range = resolveRange(
          settings,
          activeComposition.duration,
          exportScene ?? undefined,
        );
        const result = await exportVideo(runtime, {
          format: settings.format,
          height,
          quality: settings.quality,
          fps: settings.fps,
          speed: settings.speed,
          watermark: includeWatermark,
          range,
          signal: exportAbort.signal,
          onFrame: drawExportPreview,
          onProgress: (progress, statusText, eta) => {
            exportProgress = progress;
            exportStatus = statusText;
            exportEta = eta;
          },
        });
        item = recordExport(
          result.blob,
          result.extension,
          `${result.width}×${result.height} ${result.extension.toUpperCase()} at ${result.fps} FPS`,
          settings.filename,
        );
        captureEvent("video exported", {
          fps: result.fps,
          format: result.extension,
          height: result.height,
          quality: settings.quality,
          duration_seconds: range.end - range.start,
          watermark: includeWatermark,
        });
      }
      exportResult = item;
      downloadExportItem(item);
      showNotice("Export successful! Download started.");
    } catch (error) {
      if (error instanceof Error && error.name === "ExportCancelledError") {
        showNotice("Export cancelled.");
      } else {
        console.error("Video export failed:", error);
        showNotice(
          error instanceof Error ? error.message : "Video export failed.",
        );
      }
    } finally {
      exporting = false;
      exportStatus = "";
      exportAbort = undefined;
    }
  }

  function showNotice(message: string, duration = 3200): void {
    notice = message;
    window.setTimeout(() => {
      if (notice === message) notice = "";
    }, duration);
  }
</script>

<svelte:window
  on:pointerdown={closeProfileMenu}
  on:keydown={handleShellKeydown}
  on:dragenter={editorDragEnter}
  on:dragleave={editorDragLeave}
  on:dragover={(event) => {
    if (footageMode && footageEdit && hasFiles(event)) event.preventDefault();
  }}
  on:drop={editorDrop}
/>

{#if editorDropDepth > 0 && footageMode && footageEdit}
  <div class="fx-window-drop" aria-hidden="true">
    <div class="fx-window-drop__card">
      <Upload size={26} />
      <strong>{$t.editor.dropTitle}</strong>
      <span>{$t.editor.dropHint}</span>
    </div>
  </div>
{/if}

<div
  class="app"
  class:mode-local={mode === "local"}
  class:mode-cloud={mode === "cloud"}
>
  <input
    bind:this={mediaInput}
    type="file"
    multiple
    accept={`image/*,image/svg+xml,${VIDEO_ACCEPT},${AUDIO_ACCEPT}`}
    style="display: none"
    on:change={handleMediaUpload}
    disabled={uploadingMedia}
  />
  <input
    bind:this={fileInput}
    class="file-input"
    type="file"
    accept=".ts,.tsx,text/typescript"
    on:change={handleOpenFile}
  />
  <div class="code-editor-scope">
    <div class="me-motion-editor" style="--timeline-height: 218px;">
      <div
        class="me-workbench"
        class:me-no-inspector={!showInspector && !footageMode}
        class:me-footage={footageMode}
        class:fx-editor={footageMode}
        class:fx-panel-hidden={footageMode && footagePanelHidden}
        class:fx-chat-hidden={footageMode && footageChatHidden}
        class:me-has-chat={mode === "cloud" && hasEditorProject && !footageMode}
      >
        {#if footageMode && footageEdit}
          <FootageTopBar
            title={cloudProject?.name ?? footageEdit.title ?? ""}
            saveState={footageSaveState}
            {exporting}
            exportLabel={exportStatus}
            showCredits={Boolean(currentUser)}
            onBack={() => void returnHome()}
            onExport={() => void openExportDialog()}
            panelOpen={!footagePanelHidden}
            chatOpen={!footageChatHidden}
            onTogglePanel={() => setFootageLayout("panel")}
            onToggleChat={() => setFootageLayout("chat")}
          />
        {/if}
        {#if mode === "cloud"}
          <aside
            class="me-left-panel"
            class:me-home-sidebar={!hasEditorProject}
            class:me-mobile-sidebar-open={mobileSidebarOpen}
          >
            {#if footageMode && footageEdit}
              <FootagePanel
                bind:this={footagePanel}
                edit={footageEdit}
                {maxVideoBytes}
                {workspaceId}
                projectId={cloudProject?.id ?? ""}
                onGenerateCard={(segmentId) =>
                  void generateMotionCards([segmentId])}
                time={snapshot.time}
                selectedIds={footageSelection}
                onChange={(next, label) => void applyFootageEdit(next, label)}
                onSeek={(time) => runtime?.seek(time)}
                onSelect={selectFootage}
                onNotice={(message) => showNotice(message)}
                listSongs={async () =>
                  (
                    await musicApi.listAudioTracks(workspaceId, {
                      scope: "system",
                    })
                  ).tracks}
              />
            {:else if hasEditorProject}
              {@render tiffy("panel")}
            {:else}
              <nav
                id="motify-navigation"
                class="me-sidebar-home"
                aria-label={$t.nav.aria}
              >
                <div class="me-sidebar-brand">
                  <span class="me-sidebar-brand-lockup">
                    <img src="/logo.svg" alt="" width="22" height="22" />
                    <span>Motify</span>
                  </span>
                  <button
                    bind:this={mobileSidebarClose}
                    type="button"
                    class="me-sidebar-close"
                    aria-label={$t.nav.close}
                    on:click={() => closeMobileSidebar()}
                  >
                    <X size={19} />
                  </button>
                </div>
                <div class="me-sidebar-primary">
                  <button
                    class="me-sidebar-link"
                    class:me-active={centerPage === "create" ||
                      centerPage === "footage" ||
                      centerPage === "generate"}
                    aria-current={centerPage === "create" ||
                    centerPage === "footage" ||
                    centerPage === "generate"
                      ? "page"
                      : undefined}
                    on:click={() => openPage("create")}
                  >
                    <Film size={16} /><span>{$t.nav.videoEditor}</span>
                  </button>
                  <button
                    class="me-sidebar-link"
                    class:me-active={centerPage === "videos"}
                    aria-current={centerPage === "videos" ? "page" : undefined}
                    on:click={() => openPage("videos")}
                  >
                    <LayoutGrid size={16} /><span>{$t.nav.myVideos}</span>
                  </button>
                </div>

                <section
                  class="me-sidebar-recents"
                  aria-labelledby="sidebar-recents-title"
                >
                  <h2 id="sidebar-recents-title">{$t.nav.recents}</h2>
                  <div class="me-sidebar-recent-list">
                    {#each sidebarProjects.slice(0, 5) as project (project.id)}
                      <button
                        class="me-sidebar-recent"
                        class:me-current={cloudProject?.id === project.id}
                        title={project.name}
                        on:click={() => openRecentProject(project.id)}
                      >
                        <CirclePlay size={14} /><span>{project.name}</span>
                      </button>
                    {:else}
                      {#if recentsLoaded}
                        <p>{$t.nav.noVideos}</p>
                      {:else}
                        {#each [72, 58, 66] as width (width)}
                          <span
                            class="me-skeleton me-recent-skeleton"
                            style:width={`${width}%`}
                            aria-hidden="true"
                          ></span>
                        {/each}
                      {/if}
                    {/each}
                  </div>
                </section>

                <div class="me-sidebar-account">
                  {#if currentUser}
                    <div class="me-sidebar-account-row">
                      <CreditCard size={15} />
                      <span>{$t.nav.credits}</span>
                      <CreditsBadge />
                    </div>
                    <div class="me-sidebar-account-row">
                      <Gift size={15} /><span>{$t.nav.plan}</span>
                      <small class="me-sidebar-plan"
                        >{activePlan ?? $t.nav.free}</small
                      >
                    </div>
                    <!-- Refer a friend is paused for now; ReferralButton.svelte is kept for when it returns. -->
                    <DiscountOffer
                      promotion={activePromotion}
                      onRedeem={() =>
                        captureEvent("discount code redeem clicked")}
                    />
                    <div class="me-profile" bind:this={profileMenu}>
                      {#if profileMenuOpen}
                        <div class="me-profile-menu" role="menu">
                          <div class="me-profile-menu__who">
                            <strong
                              >{currentUser.displayName ||
                                currentUser.email}</strong
                            >
                            <small>{currentUser.email}</small>
                          </div>
                          <button
                            type="button"
                            role="menuitem"
                            on:click={() => openPage("settings")}
                          >
                            <Settings size={15} />
                            {$t.nav.settings}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            on:click={() => openPage("support")}
                          >
                            <LifeBuoy size={15} />
                            {$t.nav.support}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            on:click={signOutOfMotify}
                          >
                            <LogOut size={15} />
                            {$t.nav.signOut}
                          </button>
                        </div>
                      {/if}
                      <button
                        class="me-sidebar-profile"
                        aria-haspopup="menu"
                        aria-expanded={profileMenuOpen}
                        on:click={() => (profileMenuOpen = !profileMenuOpen)}
                      >
                        <span class="account-avatar" aria-hidden="true">
                          {(currentUser.displayName || currentUser.email)
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                        <span class="me-sidebar-profile__name"
                          >{currentUser.displayName || currentUser.email}</span
                        >
                        <ChevronsUpDown size={14} />
                      </button>
                    </div>
                  {:else}
                    <button
                      class="me-sidebar-signin"
                      on:click={() => openAuthDialog("signin")}
                    >
                      {$t.nav.signIn}
                    </button>
                  {/if}
                  <a
                    class="me-sidebar-upgrade"
                    class:me-sidebar-upgrade--glow={!activePlan}
                    href={PRICING_URL}
                    target="_blank"
                    rel="noopener"
                  >
                    <Crown size={15} /><span>{$t.nav.upgrade}</span>
                  </a>
                  <LangSwitch />
                </div>
              </nav>
            {/if}
          </aside>
          {#if !hasEditorProject}
            <button
              type="button"
              class="me-mobile-sidebar-backdrop"
              class:me-mobile-sidebar-open={mobileSidebarOpen}
              aria-label={$t.nav.close}
              tabindex={mobileSidebarOpen ? 0 : -1}
              on:click={() => closeMobileSidebar()}
            ></button>
          {/if}
        {:else if localPanelOpen}
          <aside class="me-left-panel">
            <div class="me-brand-row">
              <div class="brand">
                <img
                  class="logo-shell"
                  src="/logo.svg"
                  alt=""
                  width="22"
                  height="22"
                />
                <h1>Motify</h1>
              </div>
              <div class="me-brand-actions">
                <button
                  class="me-ghost-icon-btn me-tooltip"
                  aria-label="Close editor controls"
                  data-tooltip="Close editor controls"
                  on:click={() => (localPanelOpen = false)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div class="me-panel-header">
              {#if localPanelView === "assets"}
                <div class="me-panel-title">
                  <ImageIcon size={15} /> Assets
                </div>
              {:else if sourceOpen}
                <div class="me-panel-title">
                  <Braces size={15} /> Source
                </div>
                <button
                  class="me-header-icon-btn"
                  aria-label="Close composition source"
                  on:click={() => (sourceOpen = false)}
                >
                  <X size={15} />
                </button>
              {:else}
                <div class="me-panel-title">
                  <FolderOpen size={15} /> Presets
                </div>
                <button
                  class="me-header-icon-btn me-tooltip"
                  aria-label="Open composition HTML source"
                  data-tooltip="Composition source"
                  on:click={openTimelineSource}
                >
                  <Braces size={15} />
                </button>
              {/if}
            </div>

            {#if localPanelView === "assets"}
              <div class="me-panel-content">
                <h3 class="me-category-title">Project assets</h3>
                {#each localAssets as asset}
                  <a
                    class="me-local-asset"
                    href={`/assets/${asset.split("/").map(encodeURIComponent).join("/")}`}
                    target="_blank"
                    rel="noreferrer">{asset}</a
                  >
                {:else}
                  <p class="panel-copy">
                    Files in your project's assets folder appear here.
                  </p>
                {/each}
              </div>
            {:else if sourceOpen}
              <div class="me-panel-content">
                <h3 class="me-category-title">Composition source</h3>
                <div class="source-heading">
                  <Braces size={15} />
                  {localProjectName || "Unsaved project"} / composition.html
                </div>
                <pre class="source-code">{cloudFiles["composition.html"]}</pre>
                <h3 class="me-category-title">styles.css</h3>
                <pre class="source-code">{cloudFiles["styles.css"]}</pre>
                <h3 class="me-category-title">timeline.js</h3>
                <pre class="source-code">{cloudFiles["timeline.js"]}</pre>
                <h3 class="me-category-title">index.ts</h3>
                <pre class="source-code">{cloudFiles["index.ts"]}</pre>
              </div>
            {:else}
              <div class="me-panel-content">
                <h3 class="me-category-title">Presets</h3>
                <div class="me-preset-grid">
                  {#each templates as template (template.id)}
                    <button
                      class="me-preset-card"
                      disabled={openingTemplate !== null}
                      aria-busy={openingTemplate === template.id}
                      on:click={() => openTemplate(template)}
                    >
                      <span class={`me-preset-thumbnail ${template.thumbnail}`}>
                        {@render templateArt(template)}
                      </span>
                      <span class="me-preset-info"
                        ><strong class="me-preset-name">{template.name}</strong>
                        <small>{template.duration} · {template.summary}</small
                        ></span
                      >
                    </button>
                  {/each}
                </div>
                <p class="panel-copy">
                  Fast kinetic type, native product UI, overlapping handoffs,
                  and one directed GSAP timeline. No generated media.
                </p>
              </div>
            {/if}
          </aside>
        {/if}

        <div
          class="me-center-column"
          class:me-center-paged={centerPage !== null}
        >
          {#if mode === "cloud" && !hasEditorProject}
            <header class="me-mobile-header">
              <button
                bind:this={mobileSidebarTrigger}
                type="button"
                aria-label={$t.nav.open}
                aria-controls="motify-navigation"
                aria-expanded={mobileSidebarOpen}
                on:click={openMobileSidebar}
              >
                <Menu size={21} />
              </button>
              <span>Motify</span>
            </header>
          {/if}
          {#if centerPage}
            <div
              class="me-page"
              class:me-page--create={centerPage === "create" ||
                centerPage === "generate"}
              class:me-page--home={editorHome}
            >
              {#if hasEditorProject}
                <button
                  type="button"
                  class="me-page-back"
                  on:click={() => (page = null)}
                  ><ArrowLeft size={15} /> {$t.entries.backToVideo}</button
                >
              {/if}
              {#if editorHome}
                <FootageStart
                  {workspaceId}
                  onCreate={createFootageProject}
                  onSignIn={() => openAuthDialog("signin")}
                  userName={currentUser?.displayName ?? ""}
                  videoType={videoTypeOf(onboardingProfile.videoType)}
                  projects={sidebarProjects}
                  projectsLoaded={recentsLoaded}
                  onOpenProject={openRecentProject}
                  onViewProjects={() => openPage("videos")}
                  aiBlocked={cannotAfford($creditBalance, $creditEstimate)}
                  aiCredits={FOOTAGE_EDIT_CREDITS}
                  onNeedCredits={(byHand) => {
                    paywallManual = byHand;
                    captureEvent("ai edit blocked by credits", {
                      reason: "cut",
                      where: "home",
                    });
                    promptOutOfCredits("cut");
                  }}
                  intent={startIntent}
                  onIntentDone={() => (startIntent = null)}
                  draft={homeDraft}
                  onDraftTaken={() => (homeDraft = "")}
                  {brandName}
                  onBrandKit={() => navigate(BRAND_ROUTE)}
                  onGenerate={generateFromHome}
                  {maxVideoBytes}
                />
              {/if}
              {#if centerPage === "create" || centerPage === "generate"}
                <div
                  hidden={editorHome}
                  class="me-create"
                  class:me-create--guide={guideOpen}
                  class:me-create--brief={briefPrompt !== null}
                >
                  {#if briefPrompt !== null}
                    <BriefChat
                      prompt={briefPrompt ||
                        "Make a video from the attached images."}
                      images={briefImages}
                      attachments={countAttachments(stagedAssets)}
                      maxSeconds={maxFilmSeconds}
                      voiceLocked={!voiceOverAllowed}
                      notes={welcomeNotes(onboardingProfile)}
                      initialAspect={goalAspect(onboardingProfile.goal)}
                      onAttach={() => mediaInput.click()}
                      onUpgrade={openPricing}
                      onCancel={closeBrief}
                      onConfirm={(result) => void confirmBrief(result)}
                    />
                  {/if}
                  <div
                    class="me-create-composer"
                    hidden={guideOpen || briefPrompt !== null}
                  >
                    {@render tiffy("hero")}
                  </div>
                  <GuidedStart
                    bind:this={guidedStart}
                    tools={false}
                    bind:open={guideOpen}
                    disabled={$generationStore.isActive}
                    brand={guideBrand}
                    onExplore={() => openPage("templates")}
                    onPick={(type) =>
                      captureEvent("guided start picked", { type: type.id })}
                    onGenerate={generateFromTool}
                    onStoryboard={mode === "cloud" ? planToolStoryboard : null}
                    maxSeconds={maxFilmSeconds}
                    onUpgrade={openPricing}
                  />
                </div>
              {:else if centerPage === "psd"}
                <PsdStart
                  {workspaceId}
                  maxSeconds={maxFilmSeconds}
                  onCreate={createPsdProject}
                  onSignIn={() => openAuthDialog("signin")}
                />
              {:else if centerPage === "films"}
                <section class="me-page-body" aria-labelledby="templates-title">
                  <header class="me-page-header">
                    <h1 id="templates-title">{$t.pages.templatesTitle}</h1>
                    <p>
                      {$t.pages.templatesLead}
                      <a
                        href={motifySiteHref("/resources/prompt-templates")}
                        target="_blank"
                        rel="noopener">{$t.pages.promptTemplatesLink}</a
                      >.
                    </p>
                  </header>
                  <label class="me-page-search">
                    <Search size={15} />
                    <input
                      type="search"
                      placeholder={$t.pages.searchTemplates}
                      aria-label={$t.pages.searchTemplates}
                      bind:value={templateQuery}
                    />
                  </label>
                  <div class="me-chip-row" aria-label={$t.pages.categoriesAria}>
                    {#each ["All", ...templateCategories] as category (category)}
                      <button
                        type="button"
                        class="me-chip"
                        class:me-active={templateCategory === category}
                        aria-pressed={templateCategory === category}
                        on:click={() =>
                          (templateCategory = category as
                            TemplateCategory | "All")}
                        >{category === "All" ? $t.pages.all : category}</button
                      >
                    {/each}
                  </div>
                  <div class="me-template-grid">
                    {#each visibleTemplates as template (template.id)}
                      <button
                        type="button"
                        class="me-template-card"
                        aria-label={$t.pages.openTemplate.replace(
                          "{name}",
                          template.name,
                        )}
                        aria-busy={openingTemplate === template.id}
                        disabled={openingTemplate !== null}
                        on:click={() => openTemplate(template)}
                      >
                        <span
                          class={`me-preset-thumbnail me-template-thumb ${template.thumbnail}`}
                        >
                          {@render templateArt(template)}
                          <span class="me-template-duration"
                            >{template.duration}</span
                          >
                          {#if openingTemplate === template.id}
                            <span class="me-template-opening"
                              ><span class="me-spinner" aria-hidden="true"
                              ></span>{$t.pages.opening}</span
                            >
                          {/if}
                        </span>
                        <span class="me-template-meta">
                          <strong>{template.name}</strong>
                          <span class="me-template-tag"
                            >{template.category}</span
                          >
                        </span>
                        <small class="me-template-summary"
                          >{template.summary}</small
                        >
                      </button>
                    {:else}
                      <p class="me-page-empty">
                        {$t.pages.noTemplates}
                      </p>
                    {/each}
                  </div>
                </section>
              {:else if centerPage === "templates"}
                <section class="me-page-body" aria-labelledby="prompts-title">
                  <header class="me-page-header">
                    <h1 id="prompts-title">{$t.pages.promptsTitle}</h1>
                    <p>{$t.pages.promptsLead}</p>
                  </header>
                  <PromptTemplatesPanel
                    initialCategories={templateInterests}
                    onUse={usePromptTemplate}
                    onNotice={(message) => showNotice(message)}
                  />
                </section>
              {:else if centerPage === "music"}
                <section
                  class="me-page-body me-page-body--narrow"
                  aria-labelledby="music-title"
                >
                  <header class="me-page-header">
                    <h1 id="music-title">{$t.pages.musicTitle}</h1>
                    <p>
                      {$t.pages.musicLead}
                    </p>
                  </header>
                  <div class="me-library">
                    <MusicPanel
                      api={musicApi}
                      {workspaceId}
                      busy={$generationStore.isActive}
                      onUse={useAudioTrack}
                      onRemoveFromProject={removeAudioFromProject}
                      onNotice={(message) => showNotice(message)}
                    />
                  </div>
                </section>
              {:else if centerPage === "assets"}
                <section
                  class="me-page-body me-page-body--narrow"
                  aria-labelledby="assets-title"
                >
                  <header class="me-page-header">
                    <h1 id="assets-title">{$t.pages.assetsTitle}</h1>
                    <p>{$t.pages.assetsLead}</p>
                  </header>
                  <div class="me-library">
                    <AssetsPanel
                      api={musicApi}
                      {workspaceId}
                      projectId={cloudProject?.id ?? backendGenerationProjectId}
                      busy={$generationStore.isActive}
                      onUse={useLibraryAsset}
                      onManageBrand={openBrandKit}
                      onNotice={(message) => showNotice(message)}
                    />
                  </div>
                </section>
              {:else if centerPage === "videos"}
                <section
                  class="me-page-body me-videos-page"
                  aria-label={$t.nav.myVideos}
                >
                  <div class="me-videos-host" bind:this={videosHost}></div>
                </section>
              {:else if centerPage === "billing"}
                <section
                  class="me-page-body me-page-body--narrow me-billing-page"
                  aria-labelledby="billing-title"
                >
                  <header class="me-page-header">
                    <h1 id="billing-title">{$t.pages.billingTitle}</h1>
                  </header>
                  {#if currentUser}
                    <BillingPage
                      subscription={activeSubscription}
                      onOpenReceipt={openReceipt}
                    />
                    {#if receiptPaymentId}
                      {#key receiptPaymentId}
                        <ReceiptDialog
                          paymentId={receiptPaymentId}
                          onClose={closeReceipt}
                        />
                      {/key}
                    {/if}
                  {/if}
                </section>
              {:else if centerPage === "support"}
                <section
                  class="me-page-body me-page-body--narrow"
                  aria-labelledby="support-title"
                >
                  <header class="me-page-header">
                    <h1 id="support-title">{$t.pages.supportTitle}</h1>
                    <p>
                      {$t.pages.supportLead}
                    </p>
                  </header>
                  <div class="me-settings-card me-support-card">
                    <span class="me-support-icon" aria-hidden="true"
                      ><Mail size={18} /></span
                    >
                    <div class="me-support-copy">
                      <h2>{$t.pages.emailUs}</h2>
                      <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                    </div>
                    <button
                      type="button"
                      class="me-support-copy-btn"
                      aria-label={$t.pages.copyEmail}
                      on:click={copySupportEmail}
                    >
                      {#if supportEmailCopied}<Check size={14} />
                        {$t.pages.copied}{:else}<Copy size={14} />
                        {$t.pages.copy}{/if}
                    </button>
                  </div>
                  <div class="me-settings-card">
                    <h2>{$t.pages.helpFaster}</h2>
                    <ul class="me-support-list">
                      {#each $t.pages.helpItems as item (item)}<li>
                          {item}
                        </li>{/each}
                    </ul>
                  </div>
                  <a
                    class="me-support-mail"
                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Motify support")}`}
                    ><Mail size={15} /> {$t.pages.writeSupport}</a
                  >
                </section>
              {:else}
                <section
                  class="me-page-body me-page-body--narrow"
                  aria-labelledby="settings-title"
                >
                  <header class="me-page-header">
                    <h1 id="settings-title">{$t.pages.settingsTitle}</h1>
                  </header>
                  {#if currentUser}
                    <div class="me-settings-card">
                      <h2>{$t.pages.account}</h2>
                      <div class="me-settings-row">
                        <span>{$t.pages.name}</span>
                        <strong>{currentUser.displayName || "—"}</strong>
                      </div>
                      <div class="me-settings-row">
                        <span>{$t.pages.email}</span>
                        <strong>{currentUser.email}</strong>
                      </div>
                      <div class="me-settings-row">
                        <span>{$t.lang.setting}</span>
                        <LangSwitch />
                      </div>
                    </div>
                    <div class="me-settings-card">
                      <h2>{$t.pages.planCredits}</h2>
                      <div class="me-settings-row">
                        <span>{$t.pages.plan}</span>
                        <span class="me-settings-value">
                          <strong class="me-sidebar-plan"
                            >{activePlan ?? $t.nav.free}</strong
                          >
                          <a href={PRICING_URL} target="_blank" rel="noopener"
                            >{activePlan
                              ? $t.pages.changePlan
                              : $t.pages.upgrade}</a
                          >
                        </span>
                      </div>
                      <div class="me-settings-row">
                        <span>{$t.pages.credits}</span>
                        <CreditsBadge />
                      </div>
                      <div class="me-settings-row">
                        <span>{$t.pages.invoices}</span>
                        <button
                          type="button"
                          class="me-settings-link"
                          on:click={() => openPage("billing")}
                          >{$t.pages.viewBilling}</button
                        >
                      </div>
                    </div>
                    <div class="me-settings-card">
                      <h2>{$t.pages.brand}</h2>
                      <div class="me-settings-row">
                        <span>Brand DNA</span>
                        <a href={BRAND_ROUTE}>{brandName ?? $t.pages.setUp}</a>
                      </div>
                    </div>
                    <div class="me-settings-card">
                      <h2>{$t.pages.help}</h2>
                      <div class="me-settings-row">
                        <span>{$t.pages.tour}</span>
                        <button
                          type="button"
                          class="me-settings-link"
                          on:click={() => void replayTour()}
                          >{$t.pages.replayTour}</button
                        >
                      </div>
                    </div>
                    <button
                      type="button"
                      class="me-settings-signout"
                      on:click={signOutOfMotify}
                      ><LogOut size={15} /> {$t.pages.signOut}</button
                    >
                  {/if}
                </section>
              {/if}
            </div>
          {/if}
          <header class="me-center-toolbar" hidden={footageMode}>
            {#if mode === "local"}
              <div
                class="me-local-controls"
                role="toolbar"
                aria-label={$t.editor.controlsAria}
              >
                <span class="me-local-brand">Motify</span>
                <button class="btn" on:click={() => openLocalPanel("presets")}
                  >Presets</button
                >
                <button class="btn" on:click={() => openLocalPanel("assets")}
                  >Assets</button
                >
                <button class="btn" on:click={() => openLocalPanel("source")}
                  >Source</button
                >
              </div>
            {/if}
            <div class="file-info">
              <FileText size={15} /><span class="file-info__name"
                >{hasEditorProject
                  ? (cloudProject?.name ?? localProjectName) ||
                    $t.editor.unsaved
                  : $t.editor.noVideo}</span
              >
            </div>
            <div
              class="me-view-controls"
              data-tour="format"
              role="toolbar"
              aria-label={$t.editor.canvasAria}
            >
              <span class="me-view-readout"
                >{canvasView.width} × {canvasView.height}{framingPending
                  ? $t.editor.framing
                  : ""}</span
              >
              <span class="me-view-divider" aria-hidden="true"></span>
              {#if hasOriginalCanvas}
                <button
                  class="me-view-btn me-view-text-btn me-tooltip"
                  class:is-active={canvasState.aspect === "original"}
                  aria-pressed={canvasState.aspect === "original"}
                  aria-label={`Original canvas, ${activeComposition.width} × ${activeComposition.height}`}
                  data-tooltip={`The design's own size, ${activeComposition.width} × ${activeComposition.height}`}
                  disabled={!hasEditorProject}
                  on:click={() => setCanvasSettings({ aspect: "original" })}
                  >{$t.editor.original}</button
                >
              {/if}
              {#each CANVAS_ASPECTS as aspect (aspect)}
                <button
                  class="me-view-btn me-view-text-btn me-tooltip"
                  class:is-active={canvasState.aspect === aspect}
                  aria-pressed={canvasState.aspect === aspect}
                  aria-label={`Canvas ${aspectLabel(aspect)}`}
                  data-tooltip={`${ASPECT_NAMES[aspect].name} (${aspect}), ${ASPECT_NAMES[aspect].hint}`}
                  disabled={!hasEditorProject}
                  on:click={() => setCanvasSettings({ aspect })}
                  >{ASPECT_NAMES[aspect].short}</button
                >
              {/each}
              {#if mode === "cloud" && hasEditorProject && !canvasView.layout.identity}
                <button
                  class="me-view-btn me-view-text-btn me-view-relayout me-tooltip"
                  data-tooltip={`Rebuild the layout for ${canvasShapeName(canvasState.aspect)} with Tiffy`}
                  disabled={$generationStore.isActive}
                  on:click={relayoutForCanvas}
                  ><Sparkles size={13} /> {$t.editor.relayout}</button
                >
              {/if}
              <span class="me-view-divider" aria-hidden="true"></span>
              <button
                class="me-view-btn me-tooltip"
                aria-label={$t.editor.zoomOut}
                data-tooltip={$t.editor.zoomOut}
                on:click={() => (zoom = Math.max(0.3, zoom - 0.15))}
                ><Minus size={14} /></button
              >
              <span class="me-view-readout me-view-zoom"
                >{Math.round(fitScale * zoom * 100)}%</span
              >
              <button
                class="me-view-btn me-tooltip"
                aria-label={$t.editor.zoomIn}
                data-tooltip={$t.editor.zoomIn}
                on:click={() => (zoom = Math.min(1.7, zoom + 0.15))}
                ><Plus size={14} /></button
              >
              <span class="me-view-divider" aria-hidden="true"></span>
              <button
                class="me-view-btn me-view-text-btn me-tooltip"
                data-tooltip={$t.editor.fitScreen}
                on:click={fitPreview}
                ><Maximize2 size={13} /> {$t.editor.fit}</button
              >
            </div>
            <div class="actions">
              {#if mode === "cloud" && currentUser}
                <CreditsBadge />
              {/if}
              {#if mode === "cloud" && cloudProject}
                <span
                  class="save-status"
                  class:is-busy={footageSaveState !== "saved"}
                  role="status"
                  aria-live="polite"
                  >{footageSaveState === "saving"
                    ? $t.editor.saving
                    : footageSaveState === "unsaved"
                      ? $t.editor.unsavedChanges
                      : $t.editor.allSaved}</span
                >
              {/if}
              <button
                class="btn"
                title={$t.editor.saveTitle}
                on:click={saveNow}
                disabled={!hasEditorProject}
                ><Save size={15} /><span>{$t.editor.save}</span></button
              >
              <button
                class="btn btn-primary export-action me-tooltip"
                data-tour="export"
                aria-label={$t.editor.exportAria}
                data-tooltip={$t.editor.exportHint}
                on:click={openExportDialog}
                disabled={!hasEditorProject || exporting}
              >
                <Download size={15} /><span
                  >{exporting
                    ? exportStatus || $t.editor.rendering
                    : $t.editor.export}</span
                >
              </button>
            </div>
          </header>
          <main class="me-preview-container">
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions a11y_no_noninteractive_tabindex -->
            <!-- The browser's own drag of an <img> would swallow the pointer
                 events a layer is moved with, so it never starts here. -->
            <div
              class="me-stage"
              data-ph-no-autocapture
              bind:this={previewStage}
              role="application"
              aria-label={$t.editor.previewAria}
              tabindex="0"
              class:me-dragging={selectionDrag?.mode === "move"}
              on:pointerdown|capture={pressPreview}
              on:click|capture={selectFromPreview}
              on:keydown={handlePreviewKey}
              on:dragstart|capture|preventDefault={() => undefined}
            >
              {#if footageEmpty && !footageOverlay}
                <!-- An empty editor: one obvious way in, nothing to decode. -->
                <div class="fx-stage-empty">
                  <button
                    type="button"
                    class="fx-stage-empty__drop"
                    on:click={() => void footagePanel?.upload()}
                  >
                    <span class="fx-stage-empty__icon" aria-hidden="true"
                      ><Upload size={22} /></span
                    >
                    <strong>{$t.editor.emptyTitle}</strong>
                    <span>{$t.editor.emptyHint}</span>
                    <span class="fx-stage-empty__keys"
                      >{$t.editor.emptyMeta.replace(
                        "{mb}",
                        String(Math.round(maxVideoBytes / 1_000_000)),
                      )}</span
                    >
                  </button>
                </div>
              {:else if footageMode && footageOverlay}
                <div class="fx-stage-wait" role="status">
                  <span class="me-spinner me-spinner--large" aria-hidden="true"
                  ></span>
                  <strong>{footageOverlay}</strong>
                </div>
              {:else if footageMode && footageBusy && footageEdit}
                <!-- The AI's reading of the clips and the decisions it is making, over the video. -->
                <FootageThinking
                  title={footageWork.mode === "cut"
                    ? $t.editor.cutting
                    : $t.editor.editing}
                  lines={thinkingLines(
                    footageEdit.clips.map(
                      (clip) => $clipStatuses[clip.assetId],
                    ),
                    footageWork.mode,
                    footageWork.instruction,
                  )}
                />
              {:else if footageMode && footageGeneratingCards > 0}
                <!-- Motion graphics still being made: said plainly, while the rest plays. -->
                <div class="fx-stage-making" role="status">
                  <span class="me-spinner" aria-hidden="true"></span>
                  {footageGeneratingCards === 1
                    ? $t.editor.generatingOne
                    : $t.editor.generatingMany.replace(
                        "{n}",
                        String(footageGeneratingCards),
                      )}
                </div>
              {/if}
              {#if footageMode}
                {#each footageOutlines as outline (outline.id)}
                  <span
                    class="fx-outline"
                    style:left={`${outline.left}px`}
                    style:top={`${outline.top}px`}
                    style:width={`${outline.width}px`}
                    style:height={`${outline.height}px`}
                    aria-hidden="true"
                  ></span>
                {/each}
              {/if}
              <div
                class="me-canvas-shell"
                style:width={`${canvasView.width}px`}
                style:height={`${canvasView.height}px`}
                style:transform={`scale(${fitScale * zoom})`}
              >
                <div class="me-canvas-clip">
                  {#if showBackdrop}
                    <canvas
                      class="me-canvas-backdrop"
                      aria-hidden="true"
                      bind:this={backdropCanvas}
                    ></canvas>
                  {/if}
                  <div
                    class="me-canvas-frame"
                    style:width={`${canvasView.film.width}px`}
                    style:height={`${canvasView.film.height}px`}
                    style:transform={frameTransform(canvasView.layout)}
                  >
                    <div
                      class="composition-canvas"
                      style:width={`${canvasView.film.width}px`}
                      style:height={`${canvasView.film.height}px`}
                      bind:this={previewRoot}
                    ></div>
                  </div>
                </div>
                {#if footageBoxSegment && footageEdit && !exporting}
                  <div
                    class="me-canvas-frame me-canvas-overlay"
                    style:width={`${canvasView.film.width}px`}
                    style:height={`${canvasView.film.height}px`}
                    style:transform={frameTransform(canvasView.layout)}
                  >
                    <FootageTransformBox
                      edit={footageEdit}
                      segment={footageBoxSegment}
                      time={snapshot.time}
                      width={canvasView.film.width}
                      height={canvasView.film.height}
                      viewScale={fitScale * zoom * canvasView.layout.scale}
                      onChange={(next, label) =>
                        void applyFootageEdit(next, label)}
                    />
                  </div>
                {/if}
                {#if hoverLayerRect}
                  <div
                    class="me-canvas-frame me-canvas-overlay"
                    style:width={`${canvasView.film.width}px`}
                    style:height={`${canvasView.film.height}px`}
                    style:transform={frameTransform(canvasView.layout)}
                    aria-hidden="true"
                  >
                    <div
                      class="me-layer-hover"
                      style:--me-selection-ui-scale={String(
                        1 /
                          Math.max(
                            0.05,
                            fitScale * zoom * canvasView.layout.scale,
                          ),
                      )}
                      style:left={`${hoverLayerRect.left}px`}
                      style:top={`${hoverLayerRect.top}px`}
                      style:width={`${hoverLayerRect.width}px`}
                      style:height={`${hoverLayerRect.height}px`}
                    ></div>
                  </div>
                {/if}
                {#if selectionRect.visible && selectedId}
                  <div
                    class="me-canvas-frame me-canvas-overlay"
                    style:width={`${canvasView.film.width}px`}
                    style:height={`${canvasView.film.height}px`}
                    style:transform={frameTransform(canvasView.layout)}
                  >
                    <div
                      class="me-selection-overlay"
                      style:left={`${selectionRect.left}px`}
                      style:top={`${selectionRect.top}px`}
                      style:width={`${selectionRect.width}px`}
                      style:height={`${selectionRect.height}px`}
                      style:--me-selection-ui-scale={String(
                        1 /
                          Math.max(
                            0.05,
                            fitScale * zoom * canvasView.layout.scale,
                          ),
                      )}
                    >
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="me-selection-outline"
                        on:pointerdown={(event) =>
                          beginSelectionDrag(event, "move")}
                      ></div>
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="me-selection-handle handle-tl"
                        on:pointerdown={(event) =>
                          beginSelectionDrag(event, "scale")}
                      ></div>
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="me-selection-handle handle-tr"
                        on:pointerdown={(event) =>
                          beginSelectionDrag(event, "scale")}
                      ></div>
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="me-selection-handle handle-bl"
                        on:pointerdown={(event) =>
                          beginSelectionDrag(event, "scale")}
                      ></div>
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="me-selection-handle handle-br"
                        on:pointerdown={(event) =>
                          beginSelectionDrag(event, "scale")}
                      ></div>
                      {#if mode === "cloud" && !selectionDrag}
                        <div
                          class="me-selection-ai"
                          class:me-below={selectionRect.top <
                            56 /
                              Math.max(
                                0.05,
                                fitScale * zoom * canvasView.layout.scale,
                              )}
                          class:me-open={elementPromptOpen}
                        >
                          {#if elementPromptOpen}
                            <form
                              class="me-selection-ai__form"
                              on:submit={submitElementPrompt}
                            >
                              <Sparkles size={14} />
                              <input
                                bind:this={elementPromptInput}
                                bind:value={elementPromptDraft}
                                aria-label={$t.editor.describeChange}
                                placeholder={`Edit ${selectedEditorGroup?.label ?? "this element"}…`}
                                disabled={$generationStore.isActive}
                                on:keydown={elementPromptKeydown}
                              />
                              <button
                                type="submit"
                                aria-label={$t.editor.sendEdit}
                                disabled={!elementPromptDraft.trim() ||
                                  $generationStore.isActive}
                                ><ArrowUp size={14} /></button
                              >
                            </form>
                          {:else}
                            <button
                              type="button"
                              class="me-selection-ai__trigger"
                              aria-label="Edit this element with AI"
                              title={$t.editor.editWithAi}
                              disabled={$generationStore.isActive}
                              on:click={toggleElementPrompt}
                              ><Sparkles size={14} /></button
                            >
                          {/if}
                        </div>
                      {/if}
                    </div>
                  </div>
                {/if}
              </div>
            </div>
            {#if $generationStore.isActive}
              <div
                class="me-generating me-generating--generation"
                role="status"
                aria-live="polite"
              >
                <span class="me-spinner me-spinner--large" aria-hidden="true"
                ></span>
                <strong>Generating your video...</strong>
                <p>{activityVerb}...</p>
                {#if $generationProgressView?.eta}
                  <div
                    class="me-generating__bar"
                    aria-hidden="true"
                    style={`--done: ${($generationProgressView.fraction ?? 0) * 100}%`}
                  ></div>
                  <p class="me-generating__eta">
                    {$generationProgressView.eta} · {$generationProgressView.elapsed}
                  </p>
                {/if}
                {#if firstVideoPending}
                  <FirstVideoWait />
                {/if}
              </div>
            {:else if openingProject}
              <div class="me-generating" role="status">
                <span class="me-spinner me-spinner--large" aria-hidden="true"
                ></span>
                <strong>Opening your video…</strong>
              </div>
            {/if}
          </main>
          {#if footageMode && footageEdit}
            <FootageTransport
              edit={footageEdit}
              time={snapshot.time}
              duration={activeComposition.duration}
              playing={snapshot.playing}
              muted={soundMuted}
              onTogglePlay={() => void togglePlayback()}
              onSeek={(time) => runtime?.seek(time)}
              onToggleMute={toggleSound}
              onFit={fitPreview}
              onFormat={(format) =>
                void applyFootageEdit(
                  { ...footageEdit!, format },
                  `Format ${format}`,
                )}
              onToggleCaptions={() =>
                void applyFootageEdit(
                  {
                    ...footageEdit!,
                    captions: {
                      ...footageEdit!.captions,
                      enabled: !footageEdit!.captions.enabled,
                    },
                  },
                  "Captions on/off",
                )}
            />
          {/if}
          <section
            class="me-scene-bar"
            aria-label={$t.editor.scenes}
            hidden={footageMode}
          >
            <div class="me-scene-bar__transport">
              <button
                class="me-scene-bar__play"
                aria-label={snapshot.playing ? "Pause" : "Play"}
                on:click={togglePlayback}
                >{#if snapshot.playing}<Pause size={15} />{:else}<Play
                    size={15}
                  />{/if}</button
              >
              <button
                class="me-scene-bar__sound"
                aria-label={soundMuted ? "Sound on" : "Sound off"}
                aria-pressed={soundMuted}
                title={soundMuted ? "Sound on" : "Sound off"}
                on:click={toggleSound}
                >{#if soundMuted}<VolumeX size={15} />{:else}<Volume2
                    size={15}
                  />{/if}</button
              >
              <span class="me-scene-bar__time"
                >{timecode(snapshot.time)}<small>
                  / {timecode(activeComposition.duration)}</small
                ></span
              >
            </div>
            <div class="me-scene-bar__track">
              <div class="me-scene-bar__scenes">
                {#each activeComposition.scenes as scene, index (scene.id)}
                  <button
                    class="me-scene-pill"
                    class:me-active={snapshot.sceneId === scene.id}
                    style:left={`${sceneBarLeft(scene)}%`}
                    style:width={`${sceneBarWidth(index)}%`}
                    style:--scene-accent={scene.accent}
                    title={`${scene.label} · ${formatTimelineSeconds(scene.duration)}`}
                    on:click={() => seekToScene(scene)}
                    ><span>{scene.label}</span></button
                  >
                {/each}
              </div>
              <div
                class="me-scene-bar__scrub"
                class:me-scrubbing={sceneBarScrubbing}
                role="slider"
                tabindex="0"
                aria-label="Scene scrubber"
                aria-valuemin={0}
                aria-valuemax={activeComposition.duration}
                aria-valuenow={snapshot.time}
                aria-valuetext={formatTimelineSeconds(snapshot.time)}
                style:--scene-bar-progress={`${sceneBarProgress}%`}
                on:pointerdown={startSceneBarScrub}
                on:pointermove={moveSceneBarScrub}
                on:pointerup={endSceneBarScrub}
                on:pointercancel={endSceneBarScrub}
                on:keydown={sceneBarKeydown}
              ></div>
              <span
                class="me-scene-bar__playhead"
                style:left={`${sceneBarProgress}%`}
                aria-hidden="true"
              ></span>
            </div>
          </section>
          {#if footageMode && footageEdit}
            <FootageTimeline
              edit={footageEdit}
              time={snapshot.time}
              selectedIds={footageSelection}
              canUndo={footagePast.length > 0}
              canRedo={footageFuture.length > 0}
              onChange={(next, label) => void applyFootageEdit(next, label)}
              onSeek={(time) => runtime?.seek(time)}
              onSelect={selectFootage}
              onUndo={() => void undoFootage()}
              onRedo={() => void redoFootage()}
              onTogglePlay={() => void togglePlayback()}
              onSelectMany={(ids) => (footageSelection = ids)}
              projectId={cloudProject?.id ?? ""}
              onNotice={(message) => showNotice(message)}
            >
              <FootageAskBox
                slot="ask"
                selection={footageSelectionChips}
                messages={assistantMessages}
                busy={footageBusy}
                activity={footageActivity}
                canWrite={footageEdit.segments.length > 0}
                onInstruct={(text) => void runFootageInstruction(text, [])}
                onOpenChat={() => (footageSelection = [])}
              />
            </FootageTimeline>
          {/if}
          <!-- The timeline panel is off with its toggle: raw films have no tweens or layers to show. -->
          {#if timelineOpen && hasEditorProject && !footageMode}
            <section bind:this={timelinePanel} class="me-timeline-panel">
              <button class="me-timeline-resizer" aria-label="Resize timeline"
                ><span></span></button
              >
              <div class="me-timeline-toolbar">
                <div class="me-timeline-context">
                  {#if timelineMode === "scene"}
                    <button
                      class="me-timeline-back me-tooltip"
                      on:click={showProjectTimeline}
                      aria-label={$t.editor.backToScenes}
                      data-tooltip={$t.editor.backToScenes}
                      ><ArrowLeft size={14} /></button
                    >
                    <Layers3 size={14} /><span>{selectedScene()?.label}</span>
                  {:else}
                    <Layers3 size={14} /><span>{$t.editor.allScenes}</span
                    ><small>Master timeline</small>
                  {/if}
                </div>
                <div class="me-timeline-actions"></div>
              </div>
              <div
                class="me-timeline-scroll"
                style="--timeline-content-width: 1100px;"
              >
                <div class="me-ruler-row">
                  <div class="me-track-label me-ruler-label">
                    {timelineMode === "project"
                      ? "MASTER"
                      : selectedScene()?.label}
                  </div>
                  <div class="me-ruler">
                    {#each timelineTickValues as tick}<span
                        class="me-ruler-tick"
                        style:left={`${((tick - currentTimelineStart) / currentTimelineDuration) * 100}%`}
                        >{formatTimelineSeconds(tick)}</span
                      >{/each}
                    <span bind:this={playheadMarker} class="me-playhead-marker"
                    ></span>
                    <div
                      class="me-timeline-scrubber"
                      class:me-scrubbing={scrubbing}
                      role="slider"
                      tabindex="0"
                      aria-label="Timeline scrubber"
                      aria-valuemin={currentTimelineStart}
                      aria-valuemax={currentTimelineStart +
                        currentTimelineDuration}
                      aria-valuenow={snapshot.time}
                      aria-valuetext={formatTimelineSeconds(snapshot.time)}
                      on:pointerdown={startScrub}
                      on:pointermove={moveScrub}
                      on:pointerup={endScrub}
                      on:pointercancel={endScrub}
                      on:keydown={scrubKeydown}
                    ></div>
                  </div>
                </div>
                {#if timelineMode === "project"}
                  <div class="me-timeline-row project-timeline-row">
                    <button
                      class="me-track-label"
                      on:click={showProjectTimeline}
                      ><span class="me-track-thumb"><Layers3 size={12} /></span
                      ><span class="me-track-copy"
                        ><strong>Scenes</strong><small>Entire composition</small
                        ></span
                      ></button
                    >
                    <div class="me-track-lane project-scene-lane">
                      {#each activeComposition.scenes as scene}
                        <button
                          class="me-clip me-project-scene-clip"
                          style:left={`${sceneLeft(scene)}%`}
                          style:width={`${sceneWidth(scene)}%`}
                          style:--scene-accent={scene.accent}
                          on:click={() => enterScene(scene)}
                        >
                          <span
                            class="clip-accent"
                            style:background={scene.accent}
                          ></span>
                          <span class="me-clip-text">{scene.label}</span>
                          <small>{formatTimelineSeconds(scene.duration)}</small>
                        </button>
                      {/each}
                    </div>
                  </div>
                  <div class="me-timeline-row project-timeline-row">
                    <div class="me-track-label">
                      <span class="me-track-thumb"><Sparkles size={12} /></span
                      ><span class="me-track-copy"
                        ><strong>Handoffs</strong><small>0.7s overlaps</small
                        ></span
                      >
                    </div>
                    <div class="me-track-lane project-scene-lane">
                      {#each activeComposition.scenes.slice(1) as scene}
                        <button
                          class="me-project-handoff"
                          aria-label={`Preview handoff into ${scene.label}`}
                          style:left={`${((scene.start - 0.7) / activeComposition.duration) * 100}%`}
                          style:width={`${(0.7 / activeComposition.duration) * 100}%`}
                          on:click={() => runtime?.seek(scene.start - 0.35)}
                          ><span></span></button
                        >
                      {/each}
                    </div>
                  </div>
                {:else}
                  {#each sceneTracks as track (track.id)}
                    <div
                      class="me-timeline-row"
                      class:me-selected={selectedId === track.id}
                      data-track-id={track.id}
                    >
                      <button
                        class="me-track-label"
                        on:click={() => selectTrack(track)}
                        ><span class="me-track-thumb"
                          ><Layers3 size={12} /></span
                        ><span class="me-track-copy"
                          ><strong>{track.label}</strong><small
                            >{track.kind} · {formatTimelineSeconds(
                              track.start,
                            )}–{formatTimelineSeconds(track.end)}</small
                          ></span
                        ></button
                      >
                      <div class="me-track-lane">
                        <button
                          class="me-clip me-element-clip scene-timeline-clip"
                          class:me-selected-clip={selectedId === track.id}
                          style:left={`${trackLeft(track, currentTimelineStart, currentTimelineDuration)}%`}
                          style:width={`${trackWidth(track, currentTimelineStart, currentTimelineDuration)}%`}
                          on:click={() => selectTrack(track)}
                          ><span
                            class="clip-accent"
                            style:background={selectedScene()?.accent}
                          ></span><span class="me-clip-text">{track.label}</span
                          ><small class="me-clip-duration"
                            >{formatTimelineSeconds(
                              track.end - track.start,
                            )}</small
                          ></button
                        >
                      </div>
                    </div>
                  {/each}
                {/if}
              </div>
            </section>
          {/if}
        </div>

        {#if footageMode && footageEdit && footageSelection.length > 0}
          <!-- Something selected: its properties take the right column, with the AI a click away. -->
          <aside
            class="me-properties-panel fx-chat-column fx-props-column"
            aria-label="Properties"
          >
            <div class="fx-props-card">
              <FootagePanel
                view="selection"
                edit={footageEdit}
                {maxVideoBytes}
                {workspaceId}
                projectId={cloudProject?.id ?? ""}
                onGenerateCard={(segmentId) =>
                  void generateMotionCards([segmentId])}
                time={snapshot.time}
                selectedIds={footageSelection}
                onChange={(next, label) => void applyFootageEdit(next, label)}
                onSeek={(time) => runtime?.seek(time)}
                onSelect={selectFootage}
                onNotice={(message) => showNotice(message)}
                listSongs={async () =>
                  (
                    await musicApi.listAudioTracks(workspaceId, {
                      scope: "system",
                    })
                  ).tracks}
              />
            </div>
          </aside>
        {:else if footageMode && footageEdit}
          <FootageChat
            messages={assistantMessages}
            busy={footageBusy}
            activity={footageActivity}
            clipCount={footageEdit.clips.length}
            clipsReady={footageClipsReady}
            hasCut={footageEdit.segments.length > 0}
            brief={footageEdit.brief ?? ""}
            selection={footageSelectionChips}
            onDeselect={(id) => selectFootage(id, true)}
            onClearSelection={() => (footageSelection = [])}
            {workspaceId}
            answering={footageCutQuestion !== null}
            onInstruct={(text, assetIds) =>
              void runFootageInstruction(text, assetIds)}
            onRoughCut={(options) => void runFootageCut(options)}
            model={generationModel}
            modelLocked={!activePlan}
            onSelectModel={pickModel}
            onUpgradeModel={openPricing}
          />
        {/if}
        {#if showInspector}
          <aside class="me-properties-panel">
            <div class="me-inspector-head">
              <strong class="me-inspector-title">Design</strong>
            </div>
            <div class="me-inspector-body">
              {#if selectedId}
                {#if designLayers.length > 0}
                  <button
                    type="button"
                    class="me-layers-back"
                    on:click={() => selectElement("")}
                    ><ArrowLeft size={13} /> All layers</button
                  >
                {/if}
                <div class="me-selection-summary">
                  <span class="me-layer-icon"><Sparkles size={14} /></span>
                  <span
                    ><strong
                      >{selectedEditorGroup?.label ??
                        selectedTrack()?.label ??
                        selectedId}</strong
                    ><small>{selectedId} · editable layer</small></span
                  >
                </div>
                <div class="me-primary-properties">
                  {#if selectedEditorGroup && selectedEditorGroup.fields.length > 0}
                    <section class="me-inspector-section">
                      <div class="me-section-title">
                        {selectedEditorGroup.label}
                      </div>
                      {#each selectedEditorGroup.fields as field}
                        <label
                          class="me-field-line"
                          class:me-field-line--stacked={field.type === "image"}
                        >
                          <span class="me-property-label">{field.label}</span>
                          {#if field.type === "image"}
                            <span class="me-image-field-preview">
                              <img
                                src={editorFieldValue(field)}
                                alt={field.label}
                              />
                              <span class="me-image-upload">
                                <Upload size={13} />
                                <span
                                  >{uploadingMedia
                                    ? $t.editor.uploading
                                    : $t.editor.replaceImage}</span
                                >
                                <input
                                  type="file"
                                  accept="image/*"
                                  aria-label={`Replace ${field.label}`}
                                  disabled={uploadingMedia}
                                  on:change={(event) =>
                                    replaceEditorImage(field, event)}
                                />
                              </span>
                            </span>
                          {:else if field.type === "color"}
                            <span class="me-color-control">
                              <input
                                class="me-color-swatch"
                                type="color"
                                value={editorFieldInputValue(field)}
                                on:input={(event) =>
                                  changeEditorField(field, event)}
                              />
                              <output>{editorFieldInputValue(field)}</output>
                            </span>
                          {:else if field.type === "select"}
                            <select
                              class="me-text-input"
                              value={editorFieldInputValue(field)}
                              on:change={(event) =>
                                changeEditorField(field, event)}
                            >
                              {#each field.options ?? [] as option}
                                <option value={option}>{option}</option>
                              {/each}
                            </select>
                          {:else if field.type === "toggle"}
                            <input
                              class="me-toggle-input"
                              type="checkbox"
                              checked={editorFieldInputValue(field) === "true"}
                              on:change={(event) =>
                                changeEditorField(field, event)}
                            />
                          {:else}
                            <input
                              class={field.type === "range"
                                ? "me-custom-slider"
                                : "me-text-input"}
                              type={field.type === "number"
                                ? "number"
                                : field.type}
                              min={field.min}
                              max={field.max}
                              step={field.step}
                              value={editorFieldInputValue(field)}
                              on:input={(event) =>
                                changeEditorField(field, event)}
                            />
                          {/if}
                        </label>
                      {/each}
                    </section>
                  {/if}
                  {#if selectedEditorGroup?.allowTransform}
                    {#if isTextEditable()}
                      <section class="me-inspector-section">
                        <div class="me-section-title">Typography</div>
                        {#if (selectedEditorGroup?.fields.length ?? 0) === 0}
                          <div class="me-field-line">
                            <label class="me-property-label" for="property-text"
                              >Content</label
                            >
                            <input
                              id="property-text"
                              class="me-text-input"
                              type="text"
                              value={editableTextValue()}
                              on:input={setText}
                            />
                          </div>
                        {/if}
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-font-family">Font</label
                          >
                          <input
                            id="property-font-family"
                            class="me-text-input"
                            aria-label="Font family"
                            type="text"
                            value={stringStyleValue("fontFamily", "Inter")}
                            on:change={(event) =>
                              setString("fontFamily", event)}
                          />
                        </div>
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-font-size"
                            use:scrubber={"fontSize"}>Size</label
                          >
                          <span class="me-field">
                            <input
                              id="property-font-size"
                              class="me-number-input"
                              aria-label="Font size"
                              type="number"
                              min="1"
                              value={numericStyleValue("fontSize", 16)}
                              on:input={(event) => setNumber("fontSize", event)}
                            />
                            <span class="me-field-suffix">px</span>
                          </span>
                        </div>
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-font-weight">Weight</label
                          >
                          <select
                            id="property-font-weight"
                            class="me-text-input"
                            aria-label="Font weight"
                            value={stringStyleValue("fontWeight", "400")}
                            on:change={(event) =>
                              setString("fontWeight", event)}
                          >
                            <option value="300">Light</option>
                            <option value="400">Regular</option>
                            <option value="500">Medium</option>
                            <option value="600">Semibold</option>
                            <option value="700">Bold</option>
                            <option value="800">Extra bold</option>
                            <option value="900">Black</option>
                          </select>
                        </div>
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-font-style">Style</label
                          >
                          <select
                            id="property-font-style"
                            class="me-text-input"
                            aria-label="Font style"
                            value={stringStyleValue("fontStyle", "normal")}
                            on:change={(event) => setString("fontStyle", event)}
                          >
                            <option value="normal">Normal</option>
                            <option value="italic">Italic</option>
                            <option value="oblique">Oblique</option>
                          </select>
                        </div>
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-text-align">Align</label
                          >
                          <select
                            id="property-text-align"
                            class="me-text-input"
                            aria-label="Text alignment"
                            value={stringStyleValue("textAlign", "center")}
                            on:change={(event) => setString("textAlign", event)}
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-letter-spacing"
                            use:scrubber={"letterSpacing"}>Tracking</label
                          >
                          <span class="me-field">
                            <input
                              id="property-letter-spacing"
                              class="me-number-input"
                              aria-label="Letter spacing"
                              type="number"
                              step="0.1"
                              value={numericStyleValue("letterSpacing", 0)}
                              on:input={(event) =>
                                setNumber("letterSpacing", event)}
                            />
                            <span class="me-field-suffix">px</span>
                          </span>
                        </div>
                        <div class="me-field-line">
                          <label
                            class="me-property-label"
                            for="property-line-height"
                            use:scrubber={"lineHeight"}>Line height</label
                          >
                          <span class="me-field">
                            <input
                              id="property-line-height"
                              class="me-number-input"
                              aria-label="Line height"
                              type="number"
                              min="1"
                              step="1"
                              value={numericStyleValue("lineHeight", 16)}
                              on:input={(event) =>
                                setNumber("lineHeight", event)}
                            />
                            <span class="me-field-suffix">px</span>
                          </span>
                        </div>
                      </section>
                    {/if}
                    <section class="me-inspector-section">
                      <div class="me-section-title">Transform</div>
                      <div class="me-field-line">
                        <span class="me-property-label">Position</span>
                        <div class="me-field-pair">
                          <label class="me-field"
                            ><span class="me-field-prefix" use:scrubber={"x"}
                              >X</span
                            >
                            <input
                              class="me-number-input"
                              aria-label="X position"
                              title="Horizontal position"
                              type="number"
                              value={currentOverride(editorRevision).x ?? 0}
                              on:input={(event) => setNumber("x", event)}
                            /></label
                          >
                          <label class="me-field"
                            ><span class="me-field-prefix" use:scrubber={"y"}
                              >Y</span
                            >
                            <input
                              class="me-number-input"
                              aria-label="Y position"
                              title="Vertical position"
                              type="number"
                              value={currentOverride(editorRevision).y ?? 0}
                              on:input={(event) => setNumber("y", event)}
                            /></label
                          >
                        </div>
                      </div>
                      <div class="me-field-line">
                        <span class="me-property-label">Scale</span>
                        <label class="me-field"
                          ><span class="me-field-prefix" use:scrubber={"scale"}
                            >×</span
                          >
                          <input
                            class="me-number-input"
                            aria-label="Scale"
                            title="Scale selected element"
                            type="number"
                            step="0.05"
                            value={currentOverride(editorRevision).scale ?? 1}
                            on:input={(event) => setNumber("scale", event)}
                          /></label
                        >
                      </div>
                      <div class="me-field-line">
                        <span class="me-property-label">Rotate</span>
                        <label class="me-field"
                          ><span
                            class="me-field-prefix"
                            use:scrubber={"rotation"}>∠</span
                          >
                          <input
                            class="me-number-input"
                            aria-label="Rotation"
                            title="Rotate selected element"
                            type="number"
                            value={currentOverride(editorRevision).rotation ??
                              0}
                            on:input={(event) => setNumber("rotation", event)}
                          /><span class="me-field-suffix">°</span></label
                        >
                      </div>
                      <div class="me-field-line">
                        <label class="me-property-label" for="property-opacity"
                          >Opacity</label
                        >
                        <span class="me-field me-field--slider">
                          <input
                            id="property-opacity"
                            class="me-custom-slider"
                            title="Adjust opacity"
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={currentOverride(editorRevision).opacity ?? 1}
                            on:input={(event) => setNumber("opacity", event)}
                          />
                          <output
                            >{Math.round(
                              (currentOverride(editorRevision).opacity ?? 1) *
                                100,
                            )}%</output
                          >
                        </span>
                      </div>
                    </section>
                  {/if}
                  {#if selectedEditorGroup?.allowAppearance}
                    <section class="me-inspector-section">
                      <div class="me-section-title">Appearance</div>
                      {#if isSvgSelected()}
                        <label class="me-field-line">
                          <span class="me-property-label">Fill</span>
                          <span class="me-color-control">
                            <input
                              class="me-color-swatch"
                              aria-label="Fill color"
                              type="color"
                              value={colorValue("fill", "#ffffff")}
                              on:input={(event) => setColor("fill", event)}
                            />
                            <output>{colorValue("fill", "#ffffff")}</output>
                          </span>
                        </label>
                        <label class="me-field-line">
                          <span class="me-property-label">Stroke</span>
                          <span class="me-color-control">
                            <input
                              class="me-color-swatch"
                              aria-label="Stroke color"
                              type="color"
                              value={colorValue("stroke", "#5eead4")}
                              on:input={(event) => setColor("stroke", event)}
                            />
                            <output>{colorValue("stroke", "#5eead4")}</output>
                          </span>
                        </label>
                      {:else if isTextEditable()}
                        <label class="me-field-line">
                          <span class="me-property-label">Text</span>
                          <span class="me-color-control">
                            <input
                              class="me-color-swatch"
                              aria-label="Text fill color"
                              type="color"
                              value={colorValue(
                                "color",
                                "#111318",
                                editorRevision,
                              )}
                              on:input={(event) => setColor("color", event)}
                            />
                            <output
                              >{colorValue(
                                "color",
                                "#111318",
                                editorRevision,
                              )}</output
                            >
                          </span>
                        </label>
                        {#if isBackgroundTransparent(editorRevision)}
                          <div class="me-field-line">
                            <span class="me-property-label">Background</span>
                            <button
                              class="me-add-bg-btn"
                              type="button"
                              aria-label="Add background"
                              on:click={addBackground}
                            >
                              <Plus size={12} /> Add background
                            </button>
                          </div>
                        {:else}
                          <div class="me-field-line">
                            <span class="me-property-label">Background</span>
                            <div class="me-color-control">
                              <input
                                class="me-color-swatch"
                                aria-label="Background color"
                                type="color"
                                value={effectiveBackgroundColorHex(
                                  editorRevision,
                                )}
                                on:input={(event) =>
                                  setColor("backgroundColor", event)}
                              />
                              <output
                                >{effectiveBackgroundColorHex(
                                  editorRevision,
                                )}</output
                              >
                              <button
                                class="me-color-clear"
                                type="button"
                                aria-label="Remove background"
                                title="Remove background"
                                on:click={clearBackground}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </div>
                          <div class="me-field-line">
                            <label
                              class="me-property-label"
                              for="property-radius">Radius</label
                            >
                            <span class="me-field">
                              <input
                                id="property-radius"
                                class="me-number-input"
                                aria-label="Corner radius"
                                type="number"
                                min="0"
                                value={numericStyleValue(
                                  "borderRadius",
                                  0,
                                  editorRevision,
                                )}
                                on:input={(event) =>
                                  setNumber("borderRadius", event)}
                              />
                              <span class="me-field-suffix">px</span>
                            </span>
                          </div>
                        {/if}
                      {:else}
                        <div class="me-field-line">
                          <span class="me-property-label">Fill</span>
                          <div class="me-color-control">
                            <input
                              class="me-color-swatch"
                              aria-label="Fill color"
                              type="color"
                              value={effectiveBackgroundColorHex()}
                              on:input={(event) =>
                                setColor("backgroundColor", event)}
                            />
                            <output>{effectiveBackgroundColorHex()}</output>
                          </div>
                        </div>
                        <div class="me-field-line">
                          <label class="me-property-label" for="property-radius"
                            >Radius</label
                          >
                          <span class="me-field">
                            <input
                              id="property-radius"
                              class="me-number-input"
                              aria-label="Corner radius"
                              type="number"
                              min="0"
                              value={numericStyleValue("borderRadius", 0)}
                              on:input={(event) =>
                                setNumber("borderRadius", event)}
                            />
                            <span class="me-field-suffix">px</span>
                          </span>
                        </div>
                      {/if}
                    </section>
                  {/if}
                  <button
                    class="me-layer-visibility"
                    class:me-restore={currentOverride(editorRevision).hidden}
                    type="button"
                    on:click={toggleSelectedLayer}
                  >
                    {#if currentOverride(editorRevision).hidden}<Eye
                        size={14}
                      /> Restore layer{:else}<EyeOff size={14} /> Remove layer{/if}
                  </button>
                </div>
              {:else if designLayers.length > 0}
                <section class="me-layers" aria-label="Layers">
                  <div class="me-section-title">Layers</div>
                  <p class="me-layers-hint">
                    Pick a layer, even one hidden under another.
                  </p>
                  <ul class="me-layers-list">
                    {#each designLayers as layer (layer.id)}
                      <li>
                        <button
                          type="button"
                          class="me-layer-row"
                          class:me-layer-row--hidden={layer.hidden}
                          style:padding-left={`${8 + layer.depth * 14}px`}
                          on:click={() => pickDesignLayer(layer.id)}
                          on:mouseenter={() => hoverLayer(layer.id)}
                          on:mouseleave={() => hoverLayer(null)}
                          on:focus={() => hoverLayer(layer.id)}
                          on:blur={() => hoverLayer(null)}
                        >
                          <span class="me-layer-thumb" aria-hidden="true">
                            {#if layer.kind === "image" && layer.thumb}
                              <img src={layer.thumb} alt="" loading="lazy" />
                            {:else if layer.kind === "group"}
                              <FolderOpen size={14} />
                            {:else}
                              <TypeIcon size={14} />
                            {/if}
                          </span>
                          <span class="me-layer-name">{layer.label}</span>
                          {#if layer.hidden}<EyeOff
                              size={13}
                              aria-label="Hidden"
                            />{/if}
                        </button>
                      </li>
                    {/each}
                  </ul>
                </section>
              {:else}
                <div class="me-properties-empty">
                  <Sparkles size={30} /><strong>Select an element</strong><span
                    >Click an editable object in the preview to change its
                    visual properties.</span
                  >
                </div>
              {/if}
            </div>
          </aside>
        {/if}
      </div>
    </div>
    <OutOfCreditsDialog
      onUpgrade={() => {
        paywallManual = null;
        captureEvent("out of credits upgrade clicked");
      }}
      onManual={() => {
        // From the home, their clips open in the editor; in the editor it just closes.
        const byHand = paywallManual;
        paywallManual = null;
        captureEvent("out of credits edit by hand");
        byHand?.();
      }}
    />
    <SendToTeamDialog
      bind:open={teamDialogOpen}
      email={currentUser?.email ?? ""}
      summary={teamSend?.message.text ?? ""}
      attachments={teamSend?.assets.length ?? 0}
      free={activeSubscription !== null && !activePlan}
      send={sendToTeam}
      onClose={closeTeamSend}
    />
  </div>

  {#if notice}<div class="notice" role="status">{notice}</div>{/if}
  {#if tourActive && tourIndex !== null}
    <TourCoach
      steps={TOUR_STEPS}
      index={tourIndex}
      onNext={() => moveTour(1)}
      onBack={() => moveTour(-1)}
      onDone={endTour}
    />
  {/if}
  {#if welcomeOpen}
    <WelcomeFlow
      onDone={finishWelcome}
      onSkip={skipWelcome}
      name={currentUser?.displayName ?? ""}
    />
  {/if}
  {#if firstVideoDoneOpen}
    <FirstVideoDone
      plans={offerPlans}
      offerDue={planOfferDue(onboardingProfile, activePlan)}
      monthlyVideos={onboardingProfile.monthlyVideos}
      startAt={doneStartAt}
      onRate={rateFirstVideo}
      onRevise={reviseFirstVideo}
      creditsPerVideo={$lastCreditCharge && $lastCreditCharge > 0
        ? $lastCreditCharge
        : TYPICAL_VIDEO_CREDITS}
      onOfferShown={recordOfferShown}
      onUpgrade={recordOfferClicked}
      onClose={closeFirstVideoDone}
    />
  {/if}
  {#if exportDialogOpen}
    <ExportDialog
      width={canvasView.width}
      height={canvasView.height}
      aspect={canvasState.aspect}
      originalSize={hasOriginalCanvas
        ? { width: activeComposition.width, height: activeComposition.height }
        : null}
      framing={canvasState.framing}
      onCanvasChange={setCanvasSettings}
      framingApplies={canvasReshapes}
      fps={activeComposition.fps}
      duration={activeComposition.duration}
      currentScene={exportScene}
      defaultName={activeComposition.title}
      paid={exportWithoutWatermark}
      {exporting}
      progress={exportProgress}
      statusText={exportStatus}
      etaSeconds={exportEta}
      history={exportHistory}
      result={exportResult}
      support={exportSupport}
      onStart={startExport}
      onCancel={cancelExport}
      onClose={closeExportDialog}
      onDownload={downloadExportItem}
      onPreviewCanvas={(canvas) => (exportPreviewCanvas = canvas)}
    />
  {/if}
  {#if mode === "cloud"}
    {#if promotionBanner && !hasEditorProject}
      <PromotionBanner
        banner={promotionBanner}
        href={promotionHref}
        onDismiss={dismissPromotion}
      />
    {/if}
    <EarlyNoticeCard />
    <AuthDialog
      bind:open={authDialogOpen}
      bind:mode={authDialogMode}
      title={promptHeldForAuth || pendingLandingPrompt
        ? "Your prompt is waiting"
        : ""}
      subtitle={promptHeldForAuth || pendingLandingPrompt
        ? "Log in or create an account and Tiffy starts on it right away."
        : ""}
      onauthenticated={handleAuthenticated}
      onclose={cancelAuthDialog}
    />
    <CloudProjectGallery
      bind:this={cloudProjects}
      host={galleryHost}
      initialFiles={blankProjectFiles}
      width={1920}
      height={1080}
      fps={60}
      duration={5}
      on:cloudready={handleCloudReady}
      on:navigationchange={handleSidebarNavigation}
      on:projectchange={handleCloudProjectChange}
      on:notice={(event) => showNotice(event.detail)}
    />
  {/if}
</div>

{#if psdGenerating}
  <PsdGenerating
    name={psdGenerating.name}
    layers={psdGenerating.layers}
    onSkip={() => (psdGenerating = null)}
  />
{/if}

{#snippet templateArt(template: TemplateCard)}
  <span class="promo-thumbnail-art"
    ><small>{template.eyebrow}</small><strong
      >{template.headline}<br /><em>{template.accent}</em></strong
    ><i>{template.footnote}</i></span
  >
{/snippet}

{#snippet tiffy(variant: "panel" | "hero")}
  <TiffyPanel
    {variant}
    {generationModel}
    modelPicker={mode === "cloud"}
    modelLocked={!activePlan}
    onSelectModel={pickModel}
    onUpgradeModel={openPricing}
    maxSeconds={maxFilmSeconds}
    onUpgradeLength={openPricing}
    {longGeneration}
    title={projectTitle}
    onBack={variant === "panel" ? () => void returnHome() : null}
    {brandName}
    {brandProfiles}
    {selectedBrand}
    onSelectBrand={selectBrand}
    onManageBrand={openBrandKit}
    onOpenMusic={() => openPage("music")}
    onOpenAssets={() => openPage("assets")}
    versions={mode === "cloud" && cloudProject
      ? {
          api: musicApi,
          projectId: cloudProject.id,
          revision: cloudProject.revision,
          onRestore: restoreProjectVersion,
          onDownload: footageMode ? undefined : downloadProjectVersion,
        }
      : null}
    {assistantMessages}
    bind:assistantDraft
    bind:composerInput
    {activityVerb}
    {classifiedAssets}
    {stagedPreviews}
    {uploadingMedia}
    {uploadProgress}
    {uploadPreview}
    {uploadName}
    {isErrorMessage}
    {handleFixError}
    {isRetryMessage}
    {retryLastPrompt}
    {removeStagedAsset}
    {submitAssistant}
    {resizeComposer}
    {composerKeydown}
    {handlePaste}
    onAttach={() => mediaInput.click()}
    selectedAudio={$selectedAudio}
    removeSelectedAudio={(track) => deselectAudioTrack(track.id)}
    onDropFiles={handleChatDrop}
    quickAction={psdProject
      ? {
          label: "Re-animate layers",
          hint: `Tiffy animates the Photoshop layers again from the start · ${PSD_TO_VIDEO_CREDITS} credits`,
          run: () => void animatePsd(),
        }
      : null}
  />
{/snippet}
