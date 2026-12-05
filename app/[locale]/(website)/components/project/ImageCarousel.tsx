"use client";

import { useRef, useEffect, useState, useCallback, useMemo, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";
import { urlFor } from "@/sanity/lib/image";
import YellowCTA from "../YellowCTA";
import { getYouTubeVideoId, getYouTubeEmbedUrl } from "@/app/[locale]/lib/youtubeHelpers";

// ─────────────────────────────────────────────────────────────────────────────
//  Types
//
//  SanityImageSource matches whatever Sanity returns for an `image` field:
//  { _type: "image", asset: { _ref: string, _type: "reference" } }
//
//  GalleryImage is one entry from the Sanity `images` array on the project.
//  Each object has the asset reference Sanity needs to build a URL, plus the
//  alt text the editor entered in Studio.
// ─────────────────────────────────────────────────────────────────────────────
type SanityImageSource = {
	_type: "image";
	asset: { _ref: string; _type: "reference" };
	[key: string]: unknown;
};

type GalleryImage = SanityImageSource & {
	alt: string;       // Required alt text — validated in Sanity schema
	caption?: string;  // Optional caption (available but not used in this strip)
	videoUrl?: string | null;  // Optional YouTube URL — renders instead of image when set
	muteVideo?: boolean;       // Whether the carousel video is muted (default: true)
};

interface Props {
	images: GalleryImage[];
	/** Links CTA to donate flow with this project pre-selected (one-off) */
	projectSlug?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Layout constants
// ─────────────────────────────────────────────────────────────────────────────
const SLIDE_WIDTH = 320;  // px — width of each image card
const SLIDE_HEIGHT = 220;  // px — height of each image card
const GAP = 16;   // px — gap between cards
const SPEED = 0.75;  // px per frame-unit (frame-rate-independent via delta)
const STEP = SLIDE_WIDTH + GAP; // total horizontal space one slide occupies

const emptySubscribe = () => () => {};

const slideVariants = {
	enter: (dir: number) => ({
		x: dir === 0 ? 0 : dir > 0 ? 280 : -280,
		opacity: 0,
		scale: dir === 0 ? 0.92 : 0.97,
	}),
	center: {
		x: 0,
		opacity: 1,
		scale: 1,
	},
	exit: (dir: number) => ({
		x: dir === 0 ? 0 : dir > 0 ? -280 : 280,
		opacity: 0,
		scale: dir === 0 ? 0.92 : 0.97,
	}),
};

// ─────────────────────────────────────────────────────────────────────────────
//  ProjectGalleryStrip
//
//  Displays a continuously scrolling strip of project images pulled from Sanity.
//  The `images` array is duplicated so the loop resets seamlessly.
//
//  HOW IMAGE RENDERING WORKS:
//  - `images` prop is GalleryImage[] from Sanity (asset reference objects)
//  - `allSlides` = [...images, ...images] — doubled for the infinite loop illusion
//  - Each `slide` in allSlides IS the Sanity image object for that slot
//  - urlFor(slide).width(SLIDE_WIDTH * 2).url() resolves the CDN URL at 2x
//    for retina displays, using Sanity's image pipeline
//  - slide.alt provides the alt text from Studio — never derived from index
// ─────────────────────────────────────────────────────────────────────────────
export default function ProjectGalleryStrip({ images, projectSlug }: Props) {
	const trackRef = useRef<HTMLDivElement>(null);
	const animRef = useRef<number | null>(null);
	const posRef = useRef(0);
	const didDragRef = useRef(false);

	const mounted = useSyncExternalStore(
		emptySubscribe,
		() => true,
		() => false
	);
	const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
	const [direction, setDirection] = useState(0);
	const [isZoomed, setIsZoomed] = useState(false);

	const safeImages = useMemo(() => images ?? [], [images]);
	const imageSlides = useMemo(
		() => safeImages.filter((slide) => !getYouTubeVideoId(slide.videoUrl)),
		[safeImages]
	);

	// Duplicate the slides array so the strip loops seamlessly.
	// The animation resets posRef when it has scrolled exactly one full set width.
	const allSlides = useMemo(() => [...safeImages, ...safeImages], [safeImages]);
	const singleSetWidth = safeImages.length * STEP;

	const openLightbox = useCallback((index: number) => {
		if (index < 0) return;
		setDirection(0);
		setIsZoomed(false);
		setActiveImageIndex(index);
	}, []);

	const closeLightbox = useCallback(() => {
		setActiveImageIndex(null);
		setIsZoomed(false);
		setDirection(0);
	}, []);

	const goNext = useCallback(() => {
		if (imageSlides.length <= 1) return;
		setDirection(1);
		setIsZoomed(false);
		setActiveImageIndex((prev) =>
			prev === null ? 0 : (prev + 1) % imageSlides.length
		);
	}, [imageSlides.length]);

	const goPrev = useCallback(() => {
		if (imageSlides.length <= 1) return;
		setDirection(-1);
		setIsZoomed(false);
		setActiveImageIndex((prev) =>
			prev === null ? 0 : (prev - 1 + imageSlides.length) % imageSlides.length
		);
	}, [imageSlides.length]);

	const goToSlide = useCallback(
		(targetIndex: number) => {
			if (activeImageIndex === null || targetIndex === activeImageIndex) return;
			setDirection(targetIndex > activeImageIndex ? 1 : -1);
			setIsZoomed(false);
			setActiveImageIndex(targetIndex);
		},
		[activeImageIndex]
	);

	useEffect(() => {
		const track = trackRef.current;
		if (!track || singleSetWidth === 0) return;

		let last = performance.now();

		const animate = (now: number) => {
			const delta = now - last;
			last = now;

			// Move left by SPEED pixels per 60fps frame-equivalent.
			// Multiplying by (delta / (1000/60)) makes the speed frame-rate independent:
			// on a 120fps screen delta ≈ 8ms → factor ≈ 0.97 (almost same as 60fps)
			// on a 30fps screen  delta ≈ 33ms → factor ≈ 1.98 (compensates for fewer frames)
			posRef.current -= SPEED * (delta / (1000 / 60));

			// When we have scrolled a full single-set width, jump back by that amount.
			// Because allSlides = [...images, ...images], the second set is visually
			// identical to the first, so the reset is invisible to the viewer.
			if (Math.abs(posRef.current) >= singleSetWidth) {
				posRef.current += singleSetWidth;
			}

			track.style.transform = `translateX(${posRef.current}px)`;
			animRef.current = requestAnimationFrame(animate);
		};

		animRef.current = requestAnimationFrame(animate);

		return () => {
			if (animRef.current) cancelAnimationFrame(animRef.current);
		};
	}, [singleSetWidth]);

	useEffect(() => {
		if (activeImageIndex === null) return;

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				closeLightbox();
			} else if (e.key === "ArrowRight") {
				goNext();
			} else if (e.key === "ArrowLeft") {
				goPrev();
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => {
			document.body.style.overflow = previousOverflow;
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [activeImageIndex, closeLightbox, goNext, goPrev]);

	// Guard: render nothing if Sanity returned no images
	if (safeImages.length === 0) return null;

	const activeSlide =
		activeImageIndex !== null ? imageSlides[activeImageIndex] ?? null : null;

	return (
		<section className="bg-purple w-full select-none py-10 sm:py-18 flex flex-col items-center gap-12">

			{/* ── Heading ── */}
			<div className="flex items-center justify-center px-8">
				<h2 className="text-brand-white text-3xl md:text-4xl font-bold text-center">
					The Impact of This Project
				</h2>
			</div>

			{/* ── Continuously sliding image strip ── */}
			<div className="relative w-full overflow-hidden">

				{/* Left fade mask — blends the leftmost image into the purple background */}
				<div
					className="absolute left-0 top-0 bottom-0 z-10 pointer-events-none"
					style={{
						width: "60px",
						background: "linear-gradient(to right, #650199 0%, transparent 100%)",
					}}
				/>

				{/* Right fade mask */}
				<div
					className="absolute right-0 top-0 bottom-0 z-10 pointer-events-none"
					style={{
						width: "60px",
						background: "linear-gradient(to left, #650199 0%, transparent 100%)",
					}}
				/>

				{/* ── Track ── */}
				<div
					ref={trackRef}
					className="flex"
					style={{
						gap: `${GAP}px`,
						// Total track width must accommodate all slides (original + duplicate set)
						width: `${allSlides.length * STEP}px`,
						willChange: "transform",
					}}
				>
					{allSlides.map((slide, i) => (
						<div
							key={i}
							className="shrink-0 overflow-hidden"
							style={{
								width: `${SLIDE_WIDTH}px`,
								height: `${SLIDE_HEIGHT}px`,
							}}
						>
							{(() => {
								const videoId = getYouTubeVideoId(slide.videoUrl);
								if (videoId) {
									const embedUrl = getYouTubeEmbedUrl(videoId, { mute: slide.muteVideo !== false });
									return (
										<iframe
											src={embedUrl}
											allow="autoplay; encrypted-media"
											allowFullScreen
											title={slide.alt || 'Gallery video'}
											className="w-full h-full border-brand-white/50 border"
											style={{ border: 'none', pointerEvents: 'none' }}
										/>
									);
								}
								const imageIdx = imageSlides.indexOf(slide);
								return (
									<button
										type="button"
										onClick={() => openLightbox(imageIdx)}
										aria-label={slide.alt ? `View ${slide.alt}` : "View project gallery image"}
										className="group relative w-full h-full block cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow"
									>
										<img
											src={urlFor(slide).width(SLIDE_WIDTH * 2).height(SLIDE_HEIGHT * 2).fit("crop").auto("format").quality(80).url()}
											alt={slide.alt || "Project gallery image"}
											loading="lazy"
											decoding="async"
											className="w-full h-full object-cover border border-brand-white/50 transition-transform duration-300 group-hover:scale-105"
											draggable={false}
										/>
										<span
											aria-hidden="true"
											className="absolute bottom-2.5 right-2.5 inline-flex items-center justify-center rounded-full bg-black/60 p-1.5 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 backdrop-blur-xs"
										>
											<Maximize2 className="w-3.5 h-3.5" />
										</span>
									</button>
								);
							})()}
						</div>
					))}
				</div>
			</div>

			<YellowCTA
				text="Start making an impact today"
				href={
					projectSlug
						? `/donate?project=${encodeURIComponent(projectSlug)}`
						: "/donate"
				}
			/>

			{/* ── Pop-out Image Lightbox Modal ── */}
			{mounted &&
				createPortal(
					<AnimatePresence>
						{activeSlide && activeImageIndex !== null && (
							<motion.div
								key="gallery-lightbox"
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={{ duration: 0.2 }}
								className="fixed inset-0 z-9999 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md p-4 sm:p-8"
								role="dialog"
								aria-modal="true"
								aria-label={activeSlide.alt || "Project image viewer"}
								onClick={closeLightbox}
							>
								{/* Top controls bar */}
								<div
									className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between gap-4"
									onClick={(e) => e.stopPropagation()}
								>
									<span className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-white backdrop-blur-md">
										{activeImageIndex + 1} / {imageSlides.length}
									</span>

									<div className="flex items-center gap-2">
										<button
											type="button"
											onClick={() => setIsZoomed((prev) => !prev)}
											aria-label={isZoomed ? "Zoom out" : "Zoom in"}
											title={isZoomed ? "Zoom out" : "Zoom in"}
											className="inline-flex items-center justify-center rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow backdrop-blur-md"
										>
											{isZoomed ? (
												<ZoomOut className="w-5 h-5" />
											) : (
												<ZoomIn className="w-5 h-5" />
											)}
										</button>

										<button
											type="button"
											onClick={closeLightbox}
											aria-label="Close image viewer"
											title="Close (Esc)"
											className="inline-flex items-center justify-center rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow backdrop-blur-md"
										>
											<X className="w-5 h-5" />
										</button>
									</div>
								</div>

								{/* Main slide viewport */}
								<div className="relative flex w-full max-w-6xl flex-1 items-center justify-center overflow-hidden">
									{imageSlides.length > 1 && (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												goPrev();
											}}
											aria-label="Previous image"
											className="absolute left-1 sm:left-3 z-20 inline-flex items-center justify-center rounded-full bg-black/50 p-2.5 sm:p-3 text-white transition-colors hover:bg-black/75 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow backdrop-blur-sm"
										>
											<ChevronLeft className="w-6 h-6" />
										</button>
									)}

									<AnimatePresence mode="popLayout" initial={false} custom={direction}>
										<motion.div
											key={activeImageIndex}
											custom={direction}
											variants={slideVariants}
											initial="enter"
											animate="center"
											exit="exit"
											transition={{
												x: { type: "spring", stiffness: 320, damping: 32 },
												opacity: { duration: 0.2 },
												scale: { duration: 0.22 },
											}}
											drag={!isZoomed && imageSlides.length > 1 ? "x" : false}
											dragConstraints={{ left: 0, right: 0 }}
											dragElastic={0.45}
											onDragStart={() => {
												didDragRef.current = true;
											}}
											onDragEnd={(_, info) => {
												setTimeout(() => {
													didDragRef.current = false;
												}, 0);
												if (isZoomed || imageSlides.length <= 1) return;
												if (info.offset.x < -50 || info.velocity.x < -400) {
													goNext();
												} else if (info.offset.x > 50 || info.velocity.x > 400) {
													goPrev();
												}
											}}
											onClick={(e) => e.stopPropagation()}
											className={`flex items-center justify-center max-w-full max-h-full ${
												!isZoomed && imageSlides.length > 1 ? "cursor-grab active:cursor-grabbing" : ""
											}`}
										>
											<img
												src={urlFor(activeSlide).width(1600).auto("format").quality(90).url()}
												alt={activeSlide.alt || "Project gallery image"}
												draggable={false}
												onClick={() => {
													if (didDragRef.current) return;
													setIsZoomed((prev) => !prev);
												}}
												className={`max-w-[90vw] max-h-[76vh] w-auto h-auto object-contain rounded-lg shadow-2xl transition-transform duration-300 select-none ${
													isZoomed ? "scale-150 cursor-zoom-out" : "scale-100 cursor-zoom-in"
												}`}
											/>
										</motion.div>
									</AnimatePresence>

									{imageSlides.length > 1 && (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												goNext();
											}}
											aria-label="Next image"
											className="absolute right-1 sm:right-3 z-20 inline-flex items-center justify-center rounded-full bg-black/50 p-2.5 sm:p-3 text-white transition-colors hover:bg-black/75 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow backdrop-blur-sm"
										>
											<ChevronRight className="w-6 h-6" />
										</button>
									)}
								</div>

								{/* Caption & slide dot indicators */}
								<div
									className="z-20 mt-3 flex flex-col items-center gap-3 max-w-2xl text-center"
									onClick={(e) => e.stopPropagation()}
								>
									{(activeSlide.caption || activeSlide.alt) && (
										<p className="text-sm text-white/85 px-4">
											{activeSlide.caption || activeSlide.alt}
										</p>
									)}

									{imageSlides.length > 1 && (
										<div className="flex items-center gap-2 flex-wrap justify-center">
											{imageSlides.map((slide, idx) => (
												<button
													key={idx}
													type="button"
													onClick={() => goToSlide(idx)}
													aria-label={`Go to image ${idx + 1}: ${slide.alt || "gallery image"}`}
													aria-current={idx === activeImageIndex ? "true" : undefined}
													className={`h-2 rounded-full transition-all cursor-pointer ${
														idx === activeImageIndex
															? "w-6 bg-yellow"
															: "w-2 bg-white/40 hover:bg-white/70"
													}`}
												/>
											))}
										</div>
									)}
								</div>
							</motion.div>
						)}
					</AnimatePresence>,
					document.body
				)}
		</section>
	);
}