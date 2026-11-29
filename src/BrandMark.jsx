// The app's logo: the paper trail mark from public/icon.png (the same image as the tab icon). It's shown
// small, so the browser picks the smallest copy that's sharp on the screen: brand-mark-44/88/132.png
// were scaled down from icon.png, which is still offered for anything bigger.
const COPIES = [44, 88, 132];

export default function BrandMark({ size = 56, className = "" }) {
  const base = import.meta.env.BASE_URL;
  const srcSet = [...COPIES.map((width) => `${base}brand-mark-${width}.png ${width}w`), `${base}icon.png 512w`].join(", ");
  return (
    <img
      src={`${base}brand-mark-${COPIES.find((width) => width >= size) ?? 132}.png`}
      srcSet={srcSet}
      sizes={`${size}px`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`brand-mark ${className}`}
      style={{ "--mark-size": `${size}px` }}
    />
  );
}
