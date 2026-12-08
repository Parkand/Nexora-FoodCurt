import { ArrowDownLeft, ChefHat } from "lucide-react";
export default function Hero() {
  return (
    <section className="hero">
      <div className="hero-photo" />
      <div className="hero-copy">
        <div className="kicker">
          <span /> THE CHEF’S EDIT
        </div>
        <h1>
          طعم‌های متفاوت،
          <br />
          <em>یک میز مشترک.</em>
        </h1>
        <p>
          از شعلهٔ گریل تا عطر قهوه؛ از غرفه‌های موردعلاقه‌ات انتخاب کن و همه را
          در یک سفارش بگیر.
        </p>
        <a href="#menu" className="hero-btn">
          کشف منوی غذاها <ArrowDownLeft size={19} />
        </a>
      </div>
      <div className="hero-seal">
        <ChefHat size={18} /> انتخاب سرآشپز
      </div>
      <span className="hero-no">N° 01 &nbsp; / &nbsp; SIGNATURE BURGER</span>
    </section>
  );
}
