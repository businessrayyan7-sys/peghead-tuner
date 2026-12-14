package com.peghead.tuner;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Google Play Billing for Peghead Pro, exposed to the web app as window.PegheadBilling.
 *
 * Products (create these in Play Console with exactly these ids):
 *   pro_lifetime  one-time product (INAPP), e.g. $3.99
 *   pro_monthly   subscription (SUBS) with one auto-renewing base plan, e.g. $0.99 / month
 *
 * JS API (all calls return immediately; results arrive as a "peghead-billing" event on window):
 *   PegheadBilling.state()          -> JSON string {"ready":bool,"pro":bool,"via":"lifetime"|"monthly"|null}
 *   PegheadBilling.loadProducts()   -> event {type:"products", items:[{id,kind,title,price}]}
 *   PegheadBilling.buy("pro_lifetime" | "pro_monthly")
 *   PegheadBilling.restore()        -> event {type:"entitlement", ...state}
 *   PegheadBilling.manageSubscription()  opens Play's subscription page
 * Events: {type:"entitlement", ready, pro, via} | {type:"products", items}
 *         {type:"pending"} | {type:"cancelled"} | {type:"error", code, message}
 *
 * Pro is granted only from purchases that Play reports as PURCHASED; purchases are acknowledged
 * here (Play refunds unacknowledged purchases after 3 days). There is no server, so the check is
 * on-device only; good enough for a $3.99 unlock.
 */
public class BillingBridge implements PurchasesUpdatedListener {
    public static final String LIFETIME = "pro_lifetime";
    public static final String MONTHLY = "pro_monthly";
    private static final String PREFS = "peghead_billing";

    private final Activity activity;
    private final WebView web;
    private final String host;
    private final SharedPreferences prefs;
    private final BillingClient client;
    private final Map<String, ProductDetails> details = new HashMap<String, ProductDetails>();
    private volatile boolean ready = false;

    public BillingBridge(Activity activity, WebView web, String host) {
        this.activity = activity;
        this.web = web;
        this.host = host;
        this.prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        this.client = BillingClient.newBuilder(activity)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        connect();
    }

    private void connect() {
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                ready = r.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (ready) { queryDetails(); refresh(); }
                else { error(r); pushState(); }
            }

            @Override
            public void onBillingServiceDisconnected() {
                ready = false;
            }
        });
    }

    // ---------------- JS-facing methods (called on a WebView background thread) ----------------

    @JavascriptInterface
    public String state() {
        return stateJson().toString();
    }

    @JavascriptInterface
    public void loadProducts() {
        if (ready) queryDetails(); else connect();
    }

    @JavascriptInterface
    public void restore() {
        refresh();
    }

    @JavascriptInterface
    public void buy(final String productId) {
        activity.runOnUiThread(new Runnable() {
            public void run() {
                if (!fromOurPage()) return;
                ProductDetails pd = details.get(productId);
                if (!ready || pd == null) {
                    emit(event("error").putOpt("code", -1).putOpt("message", "Store not ready, try again in a moment"));
                    loadProducts();
                    return;
                }
                BillingFlowParams.ProductDetailsParams.Builder p =
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd);
                String token = offerToken(pd);
                if (token != null) p.setOfferToken(token);
                BillingFlowParams flow = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(p.build()))
                        .build();
                BillingResult r = client.launchBillingFlow(activity, flow);
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) error(r);
            }
        });
    }

    @JavascriptInterface
    public void manageSubscription() {
        activity.runOnUiThread(new Runnable() {
            public void run() {
                if (!fromOurPage()) return;
                Uri u = Uri.parse("https://play.google.com/store/account/subscriptions?sku=" + MONTHLY
                        + "&package=" + activity.getPackageName());
                try { activity.startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, u)); }
                catch (Exception ignored) { }
            }
        });
    }

    // ---------------- Native side ----------------

    /** Re-checks owned purchases (on start, on resume, on restore). */
    public void refresh() {
        if (!ready) return;
        final boolean[] lifetime = {false};
        client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (r1, inapp) -> {
                    if (r1.getResponseCode() != BillingClient.BillingResponseCode.OK) { pushState(); return; }
                    lifetime[0] = handle(inapp);
                    client.queryPurchasesAsync(
                            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
                            (r2, subs) -> {
                                if (r2.getResponseCode() != BillingClient.BillingResponseCode.OK) { pushState(); return; }
                                boolean monthly = handle(subs);
                                save(lifetime[0] ? "lifetime" : monthly ? "monthly" : null);
                                pushState();
                            });
                });
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            handle(purchases);
            refresh();
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            emit(event("cancelled"));
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            refresh();
        } else {
            error(r);
        }
    }

    /** Acknowledges new purchases; returns true if any Pro product is in PURCHASED state. */
    private boolean handle(List<Purchase> purchases) {
        boolean pro = false;
        if (purchases == null) return false;
        for (Purchase p : purchases) {
            boolean isPro = p.getProducts().contains(LIFETIME) || p.getProducts().contains(MONTHLY);
            if (!isPro) continue;
            if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                emit(event("pending"));
                continue;
            }
            if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
            pro = true;
            if (!p.isAcknowledged()) {
                client.acknowledgePurchase(
                        AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(),
                        ack -> { if (ack.getResponseCode() != BillingClient.BillingResponseCode.OK) error(ack); });
            }
        }
        return pro;
    }

    private void queryDetails() {
        query(LIFETIME, BillingClient.ProductType.INAPP);
        query(MONTHLY, BillingClient.ProductType.SUBS);
    }

    private void query(String id, String type) {
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(
                        QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(type).build()))
                .build();
        client.queryProductDetailsAsync(params, (r, result) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { error(r); return; }
            for (ProductDetails pd : result.getProductDetailsList()) details.put(pd.getProductId(), pd);
            emitProducts();
        });
    }

    private synchronized void emitProducts() {
        JSONArray items = new JSONArray();
        for (ProductDetails pd : new ArrayList<ProductDetails>(details.values())) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", pd.getProductId());
                o.put("kind", BillingClient.ProductType.SUBS.equals(pd.getProductType()) ? "subscription" : "one-time");
                o.put("title", pd.getName());
                o.put("price", price(pd));
                items.put(o);
            } catch (Exception ignored) { }
        }
        emit(event("products").putOpt("items", items));
    }

    private static String offerToken(ProductDetails pd) {
        if (BillingClient.ProductType.SUBS.equals(pd.getProductType())) {
            List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
            if (offers == null || offers.isEmpty()) return null;
            for (ProductDetails.SubscriptionOfferDetails o : offers) if (o.getOfferId() == null) return o.getOfferToken();
            return offers.get(0).getOfferToken();
        }
        List<ProductDetails.OneTimePurchaseOfferDetails> one = pd.getOneTimePurchaseOfferDetailsList();
        return (one == null || one.isEmpty()) ? null : one.get(0).getOfferToken();
    }

    private static String price(ProductDetails pd) {
        if (BillingClient.ProductType.SUBS.equals(pd.getProductType())) {
            List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
            if (offers == null || offers.isEmpty()) return null;
            ProductDetails.SubscriptionOfferDetails base = offers.get(0);
            for (ProductDetails.SubscriptionOfferDetails o : offers) if (o.getOfferId() == null) base = o;
            List<ProductDetails.PricingPhase> phases = base.getPricingPhases().getPricingPhaseList();
            return phases.isEmpty() ? null : phases.get(phases.size() - 1).getFormattedPrice();
        }
        List<ProductDetails.OneTimePurchaseOfferDetails> one = pd.getOneTimePurchaseOfferDetailsList();
        return (one == null || one.isEmpty()) ? null : one.get(0).getFormattedPrice();
    }

    // ---------------- State + events ----------------

    private void save(String via) {
        prefs.edit().putString("via", via).apply();
    }

    private JSONObject stateJson() {
        String via = prefs.getString("via", null);
        JSONObject o = new JSONObject();
        try {
            o.put("ready", ready);
            o.put("pro", via != null);
            o.put("via", via == null ? JSONObject.NULL : via);
        } catch (Exception ignored) { }
        return o;
    }

    /** Sends the current entitlement to the page (also called after each page load). */
    public void pushState() {
        JSONObject o = stateJson();
        try { o.put("type", "entitlement"); } catch (Exception ignored) { }
        emit(o);
    }

    private void error(BillingResult r) {
        emit(event("error").putOpt("code", r.getResponseCode()).putOpt("message", r.getDebugMessage()));
    }

    private static Event event(String type) {
        return new Event(type);
    }

    private void emit(Event e) {
        emit(e.json);
    }

    private void emit(final JSONObject detail) {
        activity.runOnUiThread(new Runnable() {
            public void run() {
                if (!fromOurPage()) return;
                web.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('peghead-billing',{detail:" + detail + "}));", null);
            }
        });
    }

    /** Only talk to our own bundled page, never to anything else the WebView might show. */
    private boolean fromOurPage() {
        String url = web.getUrl();
        if (url == null) return false;
        Uri u = Uri.parse(url);
        return "https".equals(u.getScheme()) && host.equals(u.getHost());
    }

    public void close() {
        try { client.endConnection(); } catch (Exception ignored) { }
    }

    /** Tiny JSON builder so call sites stay one line. */
    private static final class Event {
        final JSONObject json = new JSONObject();
        Event(String type) { putOpt("type", type); }
        Event putOpt(String k, Object v) {
            try { json.put(k, v == null ? JSONObject.NULL : v); } catch (Exception ignored) { }
            return this;
        }
    }
}
