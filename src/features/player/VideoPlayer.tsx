import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronFirst,
  ChevronLast,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { CapturedFrame } from "@/engine";
import { formatTimestamp } from "@/lib/format";
import type { SessionVideo } from "@/stores/session-context";

const PLAYBACK_RATES = [0.25, 0.5, 1, 1.5, 2] as const;

interface VideoPlayerProps {
  video: SessionVideo;
  frames: CapturedFrame[];
  capturing: boolean;
  seekTarget: { seconds: number; token: number } | null;
  onCaptureFrame: (timestampSeconds: number) => void;
  onSetRange: (start: number | null, end: number | null) => void;
}

export function VideoPlayer({
  video,
  frames,
  capturing,
  seekTarget,
  onCaptureFrame,
  onSetRange,
}: VideoPlayerProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const expandedVideoRef = useRef<HTMLVideoElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.metadata.durationSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [volume, setVolume] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);

  const frameStep = video.metadata.fps > 0 ? 1 / video.metadata.fps : 1 / 30;
  const effectiveDuration = duration > 0 ? duration : video.metadata.durationSeconds;

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(video.metadata.durationSeconds || 0);
  }, [video.id, video.metadata.durationSeconds]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.max(
        0,
        Math.min(effectiveDuration || seconds, seconds)
      );
      if (videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
      if (expandedVideoRef.current) {
        expandedVideoRef.current.currentTime = clamped;
      }
      setCurrentTime(clamped);
    },
    [effectiveDuration]
  );

  useEffect(() => {
    if (seekTarget) {
      seekTo(seekTarget.seconds);
    }
  }, [seekTarget, seekTo]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  }, []);

  const stepFrame = useCallback(
    (direction: -1 | 1) => {
      const el = videoRef.current;
      if (el && !el.paused) {
        el.pause();
      }
      seekTo(currentTime + direction * frameStep);
    },
    [currentTime, frameStep, seekTo]
  );

  const seekRelative = useCallback(
    (deltaSeconds: number) => {
      seekTo(currentTime + deltaSeconds);
    },
    [currentTime, seekTo]
  );

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
    if (expandedVideoRef.current) {
      expandedVideoRef.current.playbackRate = rate;
    }
  };

  const handleVolumeChange = (nextVolume: number) => {
    setVolume(nextVolume);
    const shouldMute = nextVolume === 0;
    setMuted(shouldMute);
    if (videoRef.current) {
      videoRef.current.volume = nextVolume;
      videoRef.current.muted = shouldMute;
    }
  };

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (videoRef.current) {
        videoRef.current.muted = next;
      }
      return next;
    });
  }, []);

  const handleSetRangeIn = useCallback(() => {
    const nextStart = currentTime;
    const nextEnd =
      video.rangeEnd !== null && video.rangeEnd >= nextStart
        ? video.rangeEnd
        : null;
    onSetRange(nextStart, nextEnd);
  }, [currentTime, onSetRange, video.rangeEnd]);

  const handleSetRangeOut = useCallback(() => {
    const nextEnd = currentTime;
    const nextStart =
      video.rangeStart !== null && video.rangeStart <= nextEnd
        ? video.rangeStart
        : 0;
    onSetRange(nextStart, nextEnd);
  }, [currentTime, onSetRange, video.rangeStart]);

  const handleTimelinePointer = (clientX: number) => {
    const track = timelineRef.current;
    if (!track || effectiveDuration <= 0) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seekTo(ratio * effectiveDuration);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        togglePlay();
      } else if (event.key === ",") {
        event.preventDefault();
        stepFrame(-1);
      } else if (event.key === ".") {
        event.preventDefault();
        stepFrame(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        seekRelative(-5);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        seekRelative(5);
      } else if (event.key.toLowerCase() === "i") {
        event.preventDefault();
        handleSetRangeIn();
      } else if (event.key.toLowerCase() === "o") {
        event.preventDefault();
        handleSetRangeOut();
      } else if (event.key.toLowerCase() === "c") {
        event.preventDefault();
        if (!capturing) {
          onCaptureFrame(currentTime);
        }
      } else if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleMute();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    capturing,
    currentTime,
    handleSetRangeIn,
    handleSetRangeOut,
    onCaptureFrame,
    seekRelative,
    stepFrame,
    toggleMute,
    togglePlay,
  ]);

  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, (currentTime / effectiveDuration) * 100)
      : 0;

  const rangeStartPct =
    video.rangeStart !== null && effectiveDuration > 0
      ? Math.min(100, (video.rangeStart / effectiveDuration) * 100)
      : null;

  const rangeEndPct =
    video.rangeEnd !== null && effectiveDuration > 0
      ? Math.min(100, (video.rangeEnd / effectiveDuration) * 100)
      : null;

  return (
    <div className="flex flex-col border-b border-[var(--border)] bg-[var(--background)]">
      {/* Video Viewport */}
      <div className="relative flex aspect-video max-h-[420px] w-full items-center justify-center bg-black">
        {video.preparingPlayback ? (
          <div className="flex flex-col items-center gap-2 px-6 text-center text-neutral-200">
            <Loader2 className="h-5 w-5 animate-spin" />
            <div className="text-xs font-medium">
              {t("player.preparingProxyTitle")}
            </div>
            <p className="max-w-sm text-[11px] text-neutral-400">
              {t("player.preparingProxyHint")}
            </p>
          </div>
        ) : video.playbackError || !video.playbackUrl ? (
          <div className="flex flex-col items-center gap-1.5 px-6 text-center text-neutral-300">
            <div className="text-xs font-medium">
              {t("player.playbackErrorTitle")}
            </div>
            {video.playbackError && (
              <p className="text-[11px] text-neutral-400">
                {t(`videos.errors.${video.playbackError}`)}
              </p>
            )}
          </div>
        ) : (
          <video
            ref={videoRef}
            key={video.playbackUrl}
            src={video.playbackUrl}
            className="h-full w-full object-contain"
            playsInline
            preload="metadata"
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (Number.isFinite(el.duration) && el.duration > 0) {
                setDuration(el.duration);
              }
              el.playbackRate = playbackRate;
              el.volume = volume;
              el.muted = muted;
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(e.currentTarget.currentTime);
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
          />
        )}

        {video.isProxy && (
          <Badge
            variant="neutral"
            className="absolute top-2.5 left-2.5 bg-black/75 text-neutral-100 border-neutral-600"
          >
            {t("player.proxyBadge")}
          </Badge>
        )}
      </div>

      {/* Interactive Timeline with Range & Frame Markers */}
      <div className="border-t border-[var(--border)] bg-[var(--surface)] px-3 pt-2.5 pb-1.5">
        <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-[var(--muted-foreground)]">
          <span className="text-[var(--foreground)] font-medium">
            {formatTimestamp(currentTime)}
          </span>
          <div className="flex items-center gap-2">
            {video.rangeStart !== null && (
              <span>
                {t("player.rangeIn")}: {formatTimestamp(video.rangeStart)}
              </span>
            )}
            {video.rangeEnd !== null && (
              <span>
                {t("player.rangeOut")}: {formatTimestamp(video.rangeEnd)}
              </span>
            )}
            <span>{formatTimestamp(effectiveDuration)}</span>
          </div>
        </div>

        <div
          ref={timelineRef}
          role="slider"
          aria-label={t("player.timelineLabel")}
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration * 1000)}
          aria-valuenow={Math.round(currentTime * 1000)}
          tabIndex={0}
          onMouseDown={(e) => {
            handleTimelinePointer(e.clientX);
            const onMove = (moveEvent: MouseEvent) =>
              handleTimelinePointer(moveEvent.clientX);
            const onUp = () => {
              window.removeEventListener("mousemove", onMove);
              window.removeEventListener("mouseup", onUp);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
          }}
          className="relative flex h-6 cursor-pointer items-center select-none"
        >
          {/* Base track */}
          <div className="relative h-1.5 w-full rounded-[2px] bg-[var(--border-strong)]">
            {/* Selected range highlight */}
            {rangeStartPct !== null && rangeEndPct !== null && (
              <div
                className="absolute top-0 bottom-0 bg-[var(--foreground)]/30"
                style={{
                  left: `${rangeStartPct}%`,
                  width: `${Math.max(0.5, rangeEndPct - rangeStartPct)}%`,
                }}
              />
            )}

            {/* Playback progress */}
            <div
              className="absolute top-0 bottom-0 left-0 rounded-l-[2px] bg-[var(--primary)]"
              style={{ width: `${progressPct}%` }}
            />

            {/* Extracted/captured frame markers */}
            {effectiveDuration > 0 &&
              frames.map((frame) => {
                const markerPct = Math.min(
                  100,
                  (frame.timestampSeconds / effectiveDuration) * 100
                );
                return (
                  <button
                    key={frame.id}
                    type="button"
                    title={t("player.markerTooltip", {
                      index: frame.sequenceNumber,
                      timestamp: formatTimestamp(frame.timestampSeconds),
                    })}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(frame.timestampSeconds);
                    }}
                    className="absolute top-1/2 h-3.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-[1px] bg-[var(--status-ok)] hover:scale-y-125 cursor-pointer"
                    style={{ left: `${markerPct}%` }}
                  />
                );
              })}

            {/* Playhead */}
            <div
              className="pointer-events-none absolute top-1/2 h-3.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-[var(--background)] bg-[var(--foreground)]"
              style={{ left: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Transport, Frame Step, Range & Capture Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("player.seekBack5")}
                onClick={() => seekRelative(-5)}
                disabled={!video.playbackUrl}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.seekBack5")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("player.stepBackFrame")}
                onClick={() => stepFrame(-1)}
                disabled={!video.playbackUrl}
              >
                <ChevronFirst className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.stepBackFrame")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="default"
                size="icon"
                aria-label={isPlaying ? t("player.pause") : t("player.play")}
                onClick={togglePlay}
                disabled={!video.playbackUrl}
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isPlaying ? t("player.pause") : t("player.play")}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("player.stepForwardFrame")}
                onClick={() => stepFrame(1)}
                disabled={!video.playbackUrl}
              >
                <ChevronLast className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.stepForwardFrame")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("player.seekForward5")}
                onClick={() => seekRelative(5)}
                disabled={!video.playbackUrl}
              >
                <RotateCw className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.seekForward5")}</TooltipContent>
          </Tooltip>
        </div>

        {/* Range In/Out + Manual Capture */}
        <div className="flex items-center gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="font-mono text-[11px]"
                onClick={handleSetRangeIn}
                disabled={!video.playbackUrl}
              >
                [ {t("player.rangeIn")}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.setRangeStart")}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="font-mono text-[11px]"
                onClick={handleSetRangeOut}
                disabled={!video.playbackUrl}
              >
                {t("player.rangeOut")} ]
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.setRangeEnd")}</TooltipContent>
          </Tooltip>

          {(video.rangeStart !== null || video.rangeEnd !== null) && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("player.clearRange")}
                  onClick={() => onSetRange(null, null)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("player.clearRange")}</TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="default"
                size="sm"
                onClick={() => onCaptureFrame(currentTime)}
                disabled={capturing || video.preparingPlayback}
              >
                {capturing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>
                  {capturing
                    ? t("player.capturingFrame")
                    : t("player.captureFrame")}
                </span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.captureTooltip")}</TooltipContent>
          </Tooltip>
        </div>

        {/* Speed, Volume, Expanded View */}
        <div className="flex items-center gap-1.5">
          <select
            aria-label={t("player.speedLabel")}
            value={playbackRate}
            onChange={(e) => handleSpeedChange(Number(e.target.value))}
            className="h-7 rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-1.5 font-mono text-[11px] text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
          >
            {PLAYBACK_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}x
              </option>
            ))}
          </select>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={muted ? t("player.unmute") : t("player.mute")}
                onClick={toggleMute}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {muted ? t("player.unmute") : t("player.mute")}
            </TooltipContent>
          </Tooltip>

          <input
            type="range"
            aria-label={t("player.volumeLabel")}
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => handleVolumeChange(Number(e.target.value))}
            className="h-1 w-16 cursor-pointer accent-[var(--primary)]"
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("player.expandView")}
                disabled={!video.playbackUrl}
                onClick={() => setExpanded(true)}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("player.expandView")}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Expanded Preview Dialog */}
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent
          closeLabel={t("player.closeExpanded")}
          className="max-w-5xl p-3"
        >
          <DialogTitle className="mb-2 truncate pr-8 font-mono text-xs">
            {video.metadata.fileName} — {formatTimestamp(currentTime)}
          </DialogTitle>
          {video.playbackUrl && (
            <video
              ref={expandedVideoRef}
              src={video.playbackUrl}
              controls
              className="max-h-[76vh] w-full rounded-[4px] bg-black object-contain"
              onLoadedMetadata={(e) => {
                e.currentTarget.currentTime = currentTime;
                e.currentTarget.playbackRate = playbackRate;
              }}
              onTimeUpdate={(e) => {
                setCurrentTime(e.currentTarget.currentTime);
                if (videoRef.current) {
                  videoRef.current.currentTime = e.currentTarget.currentTime;
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
