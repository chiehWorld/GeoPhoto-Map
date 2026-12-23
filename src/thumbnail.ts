function makeImageGlyph(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const rect = document.createElementNS(ns, "rect");
  rect.setAttribute("x", "3");
  rect.setAttribute("y", "3");
  rect.setAttribute("width", "18");
  rect.setAttribute("height", "18");
  rect.setAttribute("rx", "2");
  rect.setAttribute("ry", "2");

  const circle = document.createElementNS(ns, "circle");
  circle.setAttribute("cx", "9");
  circle.setAttribute("cy", "9");
  circle.setAttribute("r", "2");

  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21");

  svg.append(rect, circle, path);
  return svg;
}

export function appendThumb(parent: HTMLElement, src: string, alt: string) {
  const img = document.createElement("img");
  img.alt = alt;
  img.loading = "lazy";
  img.decoding = "async";
  img.draggable = false;
  img.referrerPolicy = "no-referrer";
  img.addEventListener(
    "error",
    () => {
      img.remove();
      parent.classList.add("missing");
      parent.appendChild(makeImageGlyph());
    },
    { once: true },
  );
  img.src = src;
  parent.appendChild(img);
}
