import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(SplitText, ScrollTrigger);

const CONFIG = {
  lines: { duration: 1, stagger: 0.06, ease: "expo.out" },
  words: { duration: 1, stagger: 0.03, ease: "expo.out" },
  chars: { duration: 0.6, stagger: 0.01, ease: "expo.out" },
  scrollStart: "top 72%",
  scrubStart: "top 80%",
  scrubEnd: "top 20%",
  once: true,
  markers: false,
};

const activeCleanups = new WeakMap();

export function textReveal01(scope = document, delay = 0, { ignoreManual = false } = {}) {
  const allSplitEls = [...scope.querySelectorAll("[data-reveal-01]")];
  allSplitEls.forEach((el) => activeCleanups.get(el)?.());

  const autoEls = ignoreManual
    ? allSplitEls
    : allSplitEls.filter((el) => !el.hasAttribute("data-manual"));
  gsap.set(autoEls, { visibility: "visible" });

  const cleanups = [];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  allSplitEls.forEach((el) => {
    const splitType = el.getAttribute("data-reveal-01");
    const config = CONFIG[splitType];
    if (!config) return;

    let type;
    let mask;
    let linesClass;
    let wordsClass;
    let charsClass;

    switch (splitType) {
      case "lines":
        type = "lines";
        mask = "lines";
        linesClass = "line";
        break;
      case "words":
        type = "words, lines";
        mask = "words";
        wordsClass = "word";
        linesClass = "line";
        break;
      case "chars":
        type = "chars, words, lines";
        mask = "chars";
        charsClass = "char";
        wordsClass = "word";
        linesClass = "line";
        break;
      default:
        return;
    }

    let split;
    let activeTween;
    const splitOptions = {
      type,
      mask,
      autoSplit: true,
      ...(linesClass && { linesClass }),
      ...(wordsClass && { wordsClass }),
      ...(charsClass && { charsClass }),
    };

    if (!ignoreManual && el.hasAttribute("data-manual")) {
      split = SplitText.create(el, splitOptions);
    } else {
      const scrollMode = el.getAttribute("data-scroll");
      const useScroll = el.hasAttribute("data-scroll");
      const useScrub = scrollMode === "scrub";

      split = SplitText.create(el, {
        ...splitOptions,
        onSplit(instance) {
          const durationValue = parseFloat(el.dataset.duration);
          const staggerValue = parseFloat(el.dataset.stagger);
          const delayValue = parseFloat(el.dataset.delay);
          const duration = Number.isNaN(durationValue) ? config.duration : durationValue;
          const stagger = Number.isNaN(staggerValue) ? config.stagger : staggerValue;
          const elementDelay = Number.isNaN(delayValue) ? 0 : delayValue;
          const ease = el.dataset.ease || config.ease;
          const targets = instance[splitType];
          const once = el.hasAttribute("data-once")
            ? el.getAttribute("data-once") !== "false"
            : CONFIG.once;

          if (reduceMotion) return undefined;

          const tween = {
            yPercent: 110,
            duration,
            stagger,
            delay: useScroll ? elementDelay : elementDelay + delay,
            immediateRender: true,
            ease,
          };

          if (useScrub) {
            tween.scrollTrigger = {
              trigger: el,
              start: CONFIG.scrubStart,
              end: CONFIG.scrubEnd,
              scrub: true,
              markers: CONFIG.markers,
              ...(once && { onLeave: (self) => self.kill(false) }),
            };
          } else if (useScroll) {
            const start = scrollMode || CONFIG.scrollStart;
            tween.scrollTrigger = {
              trigger: el,
              start: `clamp(${start})`,
              markers: CONFIG.markers,
              ...(once ? { once: true } : { toggleActions: "play none none reverse" }),
            };
          }

          activeTween?.kill();
          activeTween = gsap.from(targets, tween);
          return activeTween;
        },
      });
    }

    const cleanup = () => {
      activeTween?.kill();
      split.revert();
      gsap.set(el, { clearProps: "visibility" });
      if (activeCleanups.get(el) === cleanup) activeCleanups.delete(el);
    };
    activeCleanups.set(el, cleanup);
    cleanups.push(cleanup);
  });

  return () => cleanups.reverse().forEach((cleanup) => cleanup());
}
