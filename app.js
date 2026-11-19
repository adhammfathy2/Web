const productGrid = document.querySelector("#product-grid");
const cartCount = document.querySelector("#cart-count");
const drawerCount = document.querySelector("#drawer-count");
const cartItems = document.querySelector("#cart-items");
const subtotal = document.querySelector("#cart-subtotal");
const cartDrawer = document.querySelector("#cart-drawer");
const cartBackdrop = document.querySelector("#cart-backdrop");
const toast = document.querySelector("#toast");
let activeFilter = "All";
const products = [
  {
    id: "block-tee",
    name: "The Block Tee",
    category: "Tees",
    priceCents: 50000,
    badge: "THE EVERYDAY ONE",
    colors: ["#e8e1d3", "#313b35", "#c5a989"],
    image: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80",
    alt: "Relaxed fit everyday cotton t-shirt",
    stock: 25,
  },
  {
    id: "good-hoodie",
    name: "Good Days Hoodie",
    category: "Hoodies",
    priceCents: 90000,
    badge: "LOCAL FAVORITE",
    colors: ["#aaa99e", "#353c36", "#e0d2bb"],
    image: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80",
    alt: "Comfortable neutral pullover hoodie",
    stock: 15,
  },
  {
    id: "after-hours-sweat",
    name: "After Hours Sweat",
    category: "Sweats",
    priceCents: 70000,
    badge: "OFF-DUTY UNIFORM",
    colors: ["#b6b3a8", "#3f453d"],
    image: "https://images.unsplash.com/photo-1552902865-b72c031ac5ea?auto=format&fit=crop&w=800&q=80",
    alt: "Soft relaxed fit sweatpants",
    stock: 12,
  },
  {
    id: "corner-store-tee",
    name: "Corner Store Tee",
    category: "Tees",
    priceCents: 55000,
    badge: "A LITTLE EXTRA",
    colors: ["#e8e1d3", "#9d7055", "#454c43"],
    image: "https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=800&q=80",
    alt: "Casual graphic tee in a warm neutral color",
    stock: 20,
  },
  {
    id: "neighborhood-hoodie",
    name: "Neighborhood Hoodie",
    category: "Hoodies",
    priceCents: 85000,
    badge: "MADE TO LIVE IN",
    colors: ["#454d43", "#d0c6b7", "#929187"],
    image: "https://images.unsplash.com/photo-1578681994506-b8f463449011?auto=format&fit=crop&w=800&q=80",
    alt: "Relaxed dark green hooded sweatshirt",
    stock: 10,
  },
  {
    id: "weekend-sweat",
    name: "Weekend Sweat",
    category: "Sweats",
    priceCents: 75000,
    badge: "TAKE IT EASY",
    colors: ["#d0c7b9", "#6e7667", "#393e39"],
    image: "https://images.unsplash.com/photo-1580906853149-f82f7601d205?auto=format&fit=crop&w=800&q=80",
    alt: "Easy everyday sweatpants in a soft neutral shade",
    stock: 14,
  },
];
let cart = loadCart();
let toastTimer;
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "EGP" });

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("good-company-cart") || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (item) =>
        typeof item.id === "string" &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0 &&
        ["S", "M", "L", "XL"].includes(item.size),
    );
  } catch (error) {
    console.warn("Could not load the saved shopping bag.", error);
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem("good-company-cart", JSON.stringify(cart));
  } catch (error) {
    console.warn("Could not save the shopping bag.", error);
    showToast("Your bag couldn't be saved on this device.");
  }
}

function renderProducts() {
  const visibleProducts =
    activeFilter === "All"
      ? products
      : products.filter((product) => product.category === activeFilter);

  productGrid.innerHTML = visibleProducts
    .map(
      (product) => `
        <article class="product-card">
          <div class="product-image-wrap">
            <img class="product-image" src="${product.image}" alt="${product.alt}" loading="lazy" />
            <span class="product-badge">${product.badge}</span>
            <div class="product-swatch" aria-label="Available colors">
              ${product.colors.map((color) => `<span class="swatch" style="background:${color}"></span>`).join("")}
            </div>
          </div>
          <div class="product-info">
            <div>
              <h3 class="product-name">${product.name}</h3>
              <p class="product-category">${product.category} · Relaxed fit</p>
            </div>
            <p class="product-price">${money.format(product.priceCents / 100)}</p>
          </div>
          <label class="sr-only" for="size-${product.id}">Choose a size for ${product.name}</label>
          <select class="size-select" id="size-${product.id}" aria-label="Size for ${product.name}">
            <option value="M">SIZE: M</option>
            <option value="S">SIZE: S</option>
            <option value="L">SIZE: L</option>
            <option value="XL">SIZE: XL</option>
          </select>
          <button class="add-button" type="button" data-product="${product.id}" ${product.stock === 0 ? "disabled" : ""}>
            <span>${product.stock === 0 ? "OUT OF STOCK" : "ADD TO BAG"}</span><span aria-hidden="true">${product.stock === 0 ? "" : "+"}</span>
          </button>
        </article>`,
    )
    .join("");
}

function renderCart() {
  const quantity = cart.reduce((total, item) => total + item.quantity, 0);
  const total = cart.reduce((sum, item) => {
    const product = products.find((entry) => entry.id === item.id);
    return sum + (product ? (product.priceCents / 100) * item.quantity : 0);
  }, 0);
  cartCount.textContent = quantity;
  drawerCount.textContent = `(${quantity})`;
  subtotal.textContent = money.format(total);

  if (cart.length === 0) {
    cartItems.innerHTML = '<p class="cart-empty">Your bag is looking a little lonely.<br />Let’s fix that with something good.</p>';
    return;
  }

  cartItems.innerHTML = cart
    .map((item) => {
      const product = products.find((entry) => entry.id === item.id);
      if (!product) return "";
      return `
        <article class="cart-item">
          <img src="${product.image}" alt="" />
          <div>
            <p class="cart-item-name">${product.name}</p>
            <p class="cart-item-meta">Size: ${item.size}</p>
            <div class="quantity-control" aria-label="${product.name} quantity">
              <button type="button" data-quantity="-1" data-id="${item.id}" data-size="${item.size}" aria-label="Remove one ${product.name}">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-quantity="1" data-id="${item.id}" data-size="${item.size}" aria-label="Add one ${product.name}">+</button>
            </div>
          </div>
          <span class="cart-item-price">${money.format((product.priceCents / 100) * item.quantity)}</span>
        </article>`;
    })
    .join("");
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function openCart() {
  cartBackdrop.hidden = false;
  requestAnimationFrame(() => {
    cartBackdrop.classList.add("visible");
    cartDrawer.classList.add("open");
  });
  cartDrawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("cart-open");
  document.querySelector("#close-cart").focus();
}

function closeCart() {
  cartBackdrop.classList.remove("visible");
  cartDrawer.classList.remove("open");
  cartDrawer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("cart-open");
  setTimeout(() => {
    if (!cartDrawer.classList.contains("open")) cartBackdrop.hidden = true;
  }, 300);
  document.querySelector("#open-cart").focus();
}

document.querySelector(".filter-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeFilter = button.dataset.filter;
  document.querySelectorAll(".filter-button").forEach((filter) => {
    filter.classList.toggle("active", filter === button);
  });
  renderProducts();
});

document.querySelectorAll("[data-nav-category]").forEach((link) => {
  link.addEventListener("click", () => {
    activeFilter = link.dataset.navCategory;
    document.querySelectorAll(".filter-button").forEach((filter) => {
      filter.classList.toggle("active", filter.dataset.filter === activeFilter);
    });
    renderProducts();
    document.querySelector(".desktop-nav").classList.remove("menu-open");
    document.querySelector("#menu-button").setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
  });
});

productGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-product]");
  if (!button) return;
  const product = products.find((entry) => entry.id === button.dataset.product);
  if (!product) return;
  const size = productGrid.querySelector(`#size-${product.id}`).value;
  const existingItem = cart.find((item) => item.id === product.id && item.size === size);
  if (existingItem) existingItem.quantity += 1;
  else cart.push({ id: product.id, size, quantity: 1 });
  saveCart();
  renderCart();
  showToast(`${product.name}, size ${size}, added to your bag.`);
});

cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-quantity]");
  if (!button) return;
  const item = cart.find(
    (entry) => entry.id === button.dataset.id && entry.size === button.dataset.size,
  );
  if (!item) return;
  item.quantity += Number(button.dataset.quantity);
  if (item.quantity <= 0) cart = cart.filter((entry) => entry !== item);
  saveCart();
  renderCart();
});

document.querySelector("#open-cart").addEventListener("click", openCart);
document.querySelector("#close-cart").addEventListener("click", closeCart);
cartBackdrop.addEventListener("click", closeCart);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cartDrawer.classList.contains("open")) closeCart();
});

document.querySelector("#checkout-button").addEventListener("click", (event) => {
  if (cart.length === 0) {
    showToast("Your bag is empty — find something good first.");
    return;
  }
  closeCart();
  document.querySelector("#checkout-error").textContent = "";
  document.querySelector("#checkout-dialog").showModal();
});

const checkoutDialog = document.querySelector("#checkout-dialog");
const checkoutForm = document.querySelector("#checkout-form");

document.querySelector("#close-checkout").addEventListener("click", () => checkoutDialog.close());
document.querySelector("#finish-checkout").addEventListener("click", () => {
  checkoutDialog.close();
  checkoutForm.hidden = false;
  document.querySelector("#checkout-success").hidden = true;
});

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = document.querySelector("#place-order-button");
  const errorMessage = document.querySelector("#checkout-error");
  const formData = new FormData(checkoutForm);
  submitButton.disabled = true;
  submitButton.textContent = "PLACING ORDER…";
  errorMessage.textContent = "";

  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map(({ id, size, quantity }) => ({ id, size, quantity })),
        customer: {
          name: formData.get("name"),
          email: formData.get("email"),
          phone: formData.get("phone"),
          apartment: formData.get("apartment"),
          address: formData.get("address"),
        },
        paymentMethod: formData.get("paymentMethod"),
      }),
    });
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      const body = (await response.text()).trim();
      if (response.status === 403 || /^forbidden\.?$/i.test(body)) {
        throw new Error(
          "Checkout was blocked. Start the backend with npm start, then open http://127.0.0.1:3000.",
        );
      }
      throw new Error(`Checkout server returned a non-JSON response (${response.status}).`);
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not place your order. Please try again.");

    cart = [];
    saveCart();
    renderCart();
    const confirmation =
      `Order ${result.orderId} is confirmed for ${money.format(result.totalCents / 100)}. Pay in cash when it arrives.`;
    const notificationNote =
      result.notificationStatus === "sent"
        ? " The store email alert was sent."
        : " Your order was saved, but the store email alert was not sent. Please contact the store to confirm.";
    document.querySelector("#checkout-confirmation").textContent = confirmation + notificationNote;
    checkoutForm.reset();
    checkoutForm.hidden = true;
    document.querySelector("#checkout-success").hidden = false;
  } catch (error) {
    errorMessage.textContent = error.message || "Could not place your order. Please try again.";
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = 'PLACE COD ORDER <span aria-hidden="true">↗</span>';
  }
});

document.querySelector("#newsletter-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const note = document.querySelector("#newsletter-note");
  note.textContent = "Thanks — this static demo is not connected to a mailing list.";
  form.reset();
});

document.querySelector("#menu-button").addEventListener("click", (event) => {
  const menu = document.querySelector(".desktop-nav");
  const isOpen = menu.classList.toggle("menu-open");
  event.currentTarget.setAttribute("aria-expanded", String(isOpen));
  document.body.classList.toggle("menu-open", isOpen);
});

renderCart();
renderProducts();
