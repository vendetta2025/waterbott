import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, MapPin, Building2, Droplets } from 'lucide-react';
import { Building, Coordinates, WaterPoint, MapReference } from '../types';

export const LPU_MAP_IMAGE_SRC = '/assets/aistudio/LPU_Isometric_Campus_Guide_Map_1aba8aec.png';

interface CampusMapCanvasProps {
  buildings: Building[];
  waterPoints?: WaterPoint[];
  mapReferences?: MapReference[];
  selectedBuildingId?: string | null;
  selectedMapReferenceId?: string | null;
  onSelectBuilding?: (building: Building) => void;
  onSelectMapReference?: (ref: MapReference) => void;
  showHotspots?: boolean;
  showBuildingPins?: boolean;
  // Admin Placement Mode Props
  placementMode?: boolean;
  activePlacementCoords?: Coordinates | null;
  activeBuildingName?: string;
  onMapClickPlacement?: (coords: Coordinates) => void;
  onMarkerDragEnd?: (coords: Coordinates) => void;
  draggableMarkerId?: string | null;
  interactive?: boolean;
  className?: string;
}

export const CampusMapCanvas: React.FC<CampusMapCanvasProps> = ({
  buildings,
  waterPoints = [],
  mapReferences = [],
  selectedBuildingId,
  selectedMapReferenceId,
  onSelectBuilding,
  onSelectMapReference,
  showHotspots = true,
  showBuildingPins = true,
  placementMode = false,
  activePlacementCoords = null,
  activeBuildingName = '',
  onMapClickPlacement,
  onMarkerDragEnd,
  draggableMarkerId = null,
  interactive = true,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapImageRef = useRef<HTMLDivElement>(null);

  const MAP_BASE_WIDTH = 1000;
  const MAP_BASE_HEIGHT = MAP_BASE_WIDTH * (949 / 1658);
  const minZoom = 0.3;
  const maxZoom = 3.5;

  // Compute an initial zoom that fits the 1000px map cleanly inside the container (e.g. ~0.35-0.45 on narrow mobile)
  const computeFitZoom = useCallback((width: number, height: number): number => {
    if (width <= 0 || height <= 0) return 1.0;
    const fitW = (width - 16) / MAP_BASE_WIDTH;
    const fitH = (height - 16) / MAP_BASE_HEIGHT;
    const fit = Math.min(fitW, fitH);
    return Number(Math.max(minZoom, Math.min(1.0, fit)).toFixed(2));
  }, [MAP_BASE_HEIGHT]);

  // Zoom & Pan State
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isPinching, setIsPinching] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Live refs for gesture math & centering without re-triggering effects on zoom changes
  const zoomRef = useRef<number>(zoom);
  const panRef = useRef<{ x: number; y: number }>(pan);
  const fitZoomRef = useRef<number>(1.0);
  const lastContainerWidthRef = useRef<number>(0);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  // Multi-touch pointer tracking for two-finger pinch-to-zoom
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    initialDistance: number;
    initialZoom: number;
    initialPan: { x: number; y: number };
    initialMidpoint: { x: number; y: number };
  } | null>(null);

  // Admin marker dragging state
  const [draggingMarker, setDraggingMarker] = useState<boolean>(false);
  const [previewCoords, setPreviewCoords] = useState<Coordinates | null>(activePlacementCoords);

  useEffect(() => {
    setPreviewCoords(activePlacementCoords);
  }, [activePlacementCoords]);

  // Auto-fit zoom on mount and container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const applyAutoFit = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width <= 0 || height <= 0) return;

      const nextFit = computeFitZoom(width, height);
      fitZoomRef.current = nextFit;

      // Apply auto-fit on initial mount or when container width changes meaningfully (e.g. viewport resize / orientation change)
      if (
        lastContainerWidthRef.current === 0 ||
        Math.abs(width - lastContainerWidthRef.current) > 24
      ) {
        lastContainerWidthRef.current = width;
        setZoom(nextFit);
        setPan({ x: 0, y: 0 });
      }
    };

    applyAutoFit();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        applyAutoFit();
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', applyAutoFit);
    return () => window.removeEventListener('resize', applyAutoFit);
  }, [computeFitZoom]);

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(maxZoom, Number((prev + 0.25).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(minZoom, Number((prev - 0.25).toFixed(2))));
  };

  const handleResetView = () => {
    const el = containerRef.current;
    const resetZoom = el
      ? computeFitZoom(el.clientWidth, el.clientHeight)
      : fitZoomRef.current;
    fitZoomRef.current = resetZoom;
    setZoom(resetZoom);
    setPan({ x: 0, y: 0 });
  };

  // Convert viewport client coords into 0-100% normalized map coordinates
  const calculateNormalizedCoords = useCallback((clientX: number, clientY: number): Coordinates | null => {
    if (!mapImageRef.current) return null;
    const rect = mapImageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const rawX = ((clientX - rect.left) / rect.width) * 100;
    const rawY = ((clientY - rect.top) / rect.height) * 100;

    return {
      x: Number(Math.max(0, Math.min(100, rawX)).toFixed(2)),
      y: Number(Math.max(0, Math.min(100, rawY)).toFixed(2)),
    };
  }, []);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((prev) => Math.max(minZoom, Math.min(maxZoom, Number((prev + zoomFactor).toFixed(2)))));
  };

  // Pointer down: supports single-finger pan and two-finger pinch-to-zoom
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    // If clicking on a draggable marker or button with no active gesture, do not pan
    if (
      activePointersRef.current.size === 0 &&
      (e.target as HTMLElement).closest('.map-marker-interactive')
    ) {
      return;
    }

    if (placementMode && onMapClickPlacement && activePointersRef.current.size === 0) {
      const coords = calculateNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        onMapClickPlacement(coords);
        return;
      }
    }

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Safe ignore if pointer cannot be captured
    }

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      setIsPanning(true);
      setIsPinching(false);
      pinchStateRef.current = null;
      setDragStart({ x: e.clientX - panRef.current.x, y: e.clientY - panRef.current.y });
    } else if (activePointersRef.current.size === 2) {
      const pointers = Array.from(activePointersRef.current.values());
      const [p1, p2] = pointers;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

      setIsPanning(false);
      setIsPinching(true);
      pinchStateRef.current = {
        initialDistance: Math.max(dist, 1),
        initialZoom: zoomRef.current,
        initialPan: { ...panRef.current },
        initialMidpoint: mid,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingMarker) {
      const coords = calculateNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        setPreviewCoords(coords);
      }
      return;
    }

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch-to-zoom with midpoint anchoring
    if (activePointersRef.current.size === 2 && pinchStateRef.current && containerRef.current) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

      const { initialDistance, initialZoom, initialPan, initialMidpoint } = pinchStateRef.current;
      const scaleRatio = dist / initialDistance;
      const nextZoom = Number(
        Math.max(minZoom, Math.min(maxZoom, initialZoom * scaleRatio)).toFixed(3)
      );

      const rect = containerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const startOffsetX = initialMidpoint.x - centerX;
      const startOffsetY = initialMidpoint.y - centerY;
      const curOffsetX = mid.x - centerX;
      const curOffsetY = mid.y - centerY;
      const zoomRatio = nextZoom / initialZoom;

      const nextPanX = curOffsetX - (startOffsetX - initialPan.x) * zoomRatio;
      const nextPanY = curOffsetY - (startOffsetY - initialPan.y) * zoomRatio;

      setZoom(nextZoom);
      setPan({ x: Math.round(nextPanX), y: Math.round(nextPanY) });
      return;
    }

    if (!isPanning || activePointersRef.current.size !== 1) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingMarker) {
      setDraggingMarker(false);
      if (previewCoords && onMarkerDragEnd) {
        onMarkerDragEnd(previewCoords);
      }
    }

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.delete(e.pointerId);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Safe ignore
      }
    }

    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
      setIsPinching(false);
    }

    if (activePointersRef.current.size === 1) {
      // Seamlessly continue panning with the remaining finger
      const [remaining] = Array.from(activePointersRef.current.values());
      setIsPanning(true);
      setDragStart({
        x: remaining.x - panRef.current.x,
        y: remaining.y - panRef.current.y,
      });
    } else if (activePointersRef.current.size === 0) {
      setIsPanning(false);
    }
  };

  // Center on a selected building or map reference using the exact 1000px base width
  // Intentionally excludes `zoom` from deps so manual zooming never snaps pan back
  useEffect(() => {
    let targetCoords: { x: number; y: number } | null = null;

    if (selectedMapReferenceId && mapReferences.length > 0) {
      const ref = mapReferences.find((r) => r.id === selectedMapReferenceId);
      if (ref) {
        targetCoords = { x: ref.map_x, y: ref.map_y };
      }
    } else if (selectedBuildingId) {
      const b = buildings.find((b) => b.id === selectedBuildingId);
      if (b?.coordinates) {
        targetCoords = b.coordinates;
      }
    }

    if (targetCoords) {
      const currentZoom = zoomRef.current;
      const offsetFromCenterX = ((targetCoords.x - 50) / 100) * MAP_BASE_WIDTH;
      const offsetFromCenterY = ((targetCoords.y - 50) / 100) * MAP_BASE_HEIGHT;

      setPan({
        x: Math.round(-offsetFromCenterX * currentZoom),
        y: Math.round(-offsetFromCenterY * currentZoom),
      });
    }
  }, [selectedBuildingId, selectedMapReferenceId, buildings, mapReferences, MAP_BASE_HEIGHT]);

  // Only render buildings that have verified coordinates
  const pinnedBuildings = buildings.filter(
    (b): b is Building & { coordinates: Coordinates } =>
      Boolean(b.coordinates && typeof b.coordinates.x === 'number' && typeof b.coordinates.y === 'number')
  );

  const isDirectManipulating = isPanning || isPinching || draggingMarker;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ touchAction: 'none' }}
      className={`relative w-full h-full min-h-[420px] sm:min-h-[500px] overflow-hidden select-none bg-stone-100/90 border border-slate-200 rounded-xl ${
        placementMode ? 'cursor-crosshair' : isPanning ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
      aria-label="Campus Interactive Map"
    >
      {/* Pan & Zoom Transform Layer */}
      <div
        className={`w-full h-full flex items-center justify-center origin-center ${
          isDirectManipulating
            ? 'transition-none'
            : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          touchAction: 'none',
        }}
      >
        {/* Map Image Container preserving original 1658 x 949 aspect ratio */}
        <div
          ref={mapImageRef}
          className="relative shadow-md shrink-0 select-none pointer-events-auto"
          style={{
            width: `${MAP_BASE_WIDTH}px`,
            maxWidth: 'none',
            aspectRatio: '1658 / 949',
          }}
        >
          {/* LPU Campus Map Image Asset */}
          <img
            src={LPU_MAP_IMAGE_SRC}
            alt="Lovely Professional University Campus Map"
            className="w-full h-full object-contain pointer-events-none block rounded-sm"
            draggable={false}
          />

          {/* Placement Crosshair Guideline Overlay in Admin Mode */}
          {placementMode && (
            <div className="absolute inset-0 bg-teal-900/5 pointer-events-none border border-teal-600/20" />
          )}

          {/* Interactive Printed Building Number Hotspots Overlay (Step 4A) */}
          {showHotspots &&
            mapReferences.map((ref) => {
              const isSelected = selectedMapReferenceId === ref.id;
              const isIdentified = ref.identificationStatus === 'IDENTIFIED';
              const linkedBuilding = ref.linkedBuildingId
                ? buildings.find((b) => b.id === ref.linkedBuildingId)
                : null;

              return (
                <div
                  key={ref.id}
                  style={{
                    left: `${ref.map_x}%`,
                    top: `${ref.map_y}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute z-15 group map-marker-interactive cursor-pointer select-none ${
                    isSelected ? 'z-35' : ''
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectMapReference?.(ref);
                    if (linkedBuilding) {
                      onSelectBuilding?.(linkedBuilding);
                    }
                  }}
                  onPointerDown={(e) => {
                    // Stop pointer down propagation so clicking doesn't trigger map dragging
                    e.stopPropagation();
                  }}
                  aria-label={`Printed Map Location #${ref.mapNumber}`}
                >
                  {/* Hotspot Target Hitbox (compact 24px x 24px) */}
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] font-bold transition-all duration-150 shadow-sm ${
                      isSelected
                        ? 'bg-cyan-500 text-slate-950 ring-4 ring-cyan-300 ring-offset-2 ring-offset-slate-900 scale-125 shadow-lg'
                        : isIdentified
                        ? 'bg-teal-900/90 text-cyan-200 border border-teal-400 hover:bg-teal-800 hover:scale-115 shadow-xs'
                        : 'bg-amber-500/95 text-slate-950 border border-amber-300 hover:bg-amber-400 hover:scale-115 shadow-xs'
                    }`}
                  >
                    <span>{ref.mapNumber}</span>
                  </div>

                  {/* Floating Tooltip Popover */}
                  <div
                    className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-0.5 rounded text-[10px] whitespace-nowrap shadow-md pointer-events-none transition-all duration-150 z-40 ${
                      isSelected
                        ? 'opacity-100 bg-slate-900 text-cyan-200 ring-1 ring-cyan-400'
                        : 'opacity-0 group-hover:opacity-100 bg-slate-900/95 text-white'
                    }`}
                  >
                    <span className="font-bold font-mono">#{ref.mapNumber}</span>
                    {ref.legendLabel && <span className="opacity-80"> · {ref.legendLabel}</span>}
                    <span
                      className={`ml-1.5 text-[9px] px-1 py-0.2 rounded font-sans ${
                        isIdentified
                          ? 'bg-teal-800 text-teal-200'
                          : 'bg-amber-800/80 text-amber-200'
                      }`}
                    >
                      {isIdentified ? (linkedBuilding ? linkedBuilding.code : 'Linked') : 'Unconfigured'}
                    </span>
                  </div>
                </div>
              );
            })}

          {/* Render Pinned Building Markers */}
          {showBuildingPins &&
            pinnedBuildings.map((building) => {
              const isSelected = building.id === selectedBuildingId;
              const isDraggable = draggableMarkerId === building.id;

              return (
                <div
                  key={building.id}
                  style={{
                    left: `${building.coordinates.x}%`,
                    top: `${building.coordinates.y}%`,
                    transform: 'translate(-50%, -100%)',
                  }}
                  className={`absolute z-20 group map-marker-interactive cursor-pointer ${
                    isSelected ? 'z-30' : ''
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBuilding?.(building);
                  }}
                  onPointerDown={(e) => {
                    if (isDraggable) {
                      e.stopPropagation();
                      setDraggingMarker(true);
                    }
                  }}
                >
                  {/* Visual Marker Pin - Distinct Building Style */}
                  <div
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-bold transition-all shadow-md ${
                      isSelected
                        ? 'bg-teal-900 text-white ring-2 ring-white ring-offset-2 ring-offset-teal-900 scale-110'
                        : 'bg-white/95 text-slate-800 border border-slate-300 hover:bg-teal-800 hover:text-white'
                    }`}
                  >
                    <Building2 className={`w-3.5 h-3.5 ${isSelected ? 'text-cyan-200' : 'text-teal-700 group-hover:text-cyan-200'}`} />
                    <span className="whitespace-nowrap font-mono text-[11px]">{building.code}</span>
                  </div>

                  {/* Pin stem */}
                  <div className="w-0.5 h-2 bg-slate-800 mx-auto -mt-0.5" />
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-900 mx-auto -mt-0.5" />

                  {/* Building Label popover */}
                  <div
                    className={`absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-0.5 rounded bg-slate-900/90 text-white text-[10px] whitespace-nowrap shadow-sm pointer-events-none transition-opacity ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {building.name} · {building.floorsCount} Fl
                  </div>
                </div>
              );
            })}

          {/* Render Water Point Markers (if coordinates present) */}
          {waterPoints
            .filter((wp): wp is WaterPoint & { coordinates: Coordinates } => Boolean(wp.coordinates))
            .map((wp) => (
              <div
                key={wp.id}
                style={{
                  left: `${wp.coordinates.x}%`,
                  top: `${wp.coordinates.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute z-10 group map-marker-interactive cursor-pointer"
                title={`${wp.buildingName} - Floor ${wp.floorNumber} (${wp.locationDetails})`}
              >
                <div className="w-5 h-5 rounded-full bg-cyan-600 border-2 border-white text-white flex items-center justify-center shadow-sm hover:scale-125 transition-transform">
                  <Droplets className="w-3 h-3" />
                </div>
              </div>
            ))}

          {/* Admin Placement Preview Marker */}
          {placementMode && previewCoords && (
            <div
              style={{
                left: `${previewCoords.x}%`,
                top: `${previewCoords.y}%`,
                transform: 'translate(-50%, -100%)',
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingMarker(true);
              }}
              className="absolute z-40 map-marker-interactive cursor-move animate-bounce-short"
            >
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-xs shadow-lg ring-2 ring-white">
                <MapPin className="w-3.5 h-3.5 text-slate-950" />
                <span className="whitespace-nowrap">{activeBuildingName || 'New Placement'}</span>
                <span className="text-[10px] opacity-80 font-mono">
                  ({previewCoords.x}%, {previewCoords.y}%)
                </span>
              </div>
              <div className="w-0.5 h-2.5 bg-amber-600 mx-auto" />
              <div className="w-2 h-2 rounded-full bg-amber-700 ring-4 ring-amber-400/40 mx-auto -mt-0.5" />
            </div>
          )}
        </div>
      </div>

      {/* Floating Apple Maps-style Controls */}
      <div className="absolute bottom-4 right-4 z-30 flex flex-col items-center gap-1 bg-white/95 backdrop-blur-md rounded-lg border border-slate-200 p-1 shadow-md">
        <button
          onClick={handleZoomIn}
          title="Zoom In"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          onClick={handleZoomOut}
          title="Zoom Out"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <div className="w-5 h-[1px] bg-slate-200 my-0.5" />

        <button
          onClick={handleResetView}
          title="Reset View"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Reset map position and zoom"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Floating Zoom & Pan Indicator */}
      <div className="absolute bottom-4 left-4 z-30 bg-white/90 backdrop-blur-md rounded-md border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 font-mono shadow-xs flex items-center gap-2">
        <span>Zoom: {Math.round(zoom * 100)}%</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>Drag to pan · Pinch or scroll to zoom</span>
      </div>
    </div>
  );
};
