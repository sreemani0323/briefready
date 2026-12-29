/** Shows on the first screen what a review looks like, with a made-up message. */
export function Preview() {
  return (
    <figure className="preview" aria-labelledby="preview-title">
      <figcaption id="preview-title">What you get back</figcaption>
      <p className="message">
        Need a <mark className="confirmed">website for our bakery</mark>, people should <mark className="confirmed">see the menu</mark>. Need it{" "}
        <mark className="unclear">ASAP</mark>!
      </p>
      <dl>
        <div className="confirmed">
          <dt>
            <span className="tag">Confirmed</span>
          </dt>
          <dd>Website for our bakery, where people see the menu</dd>
        </div>
        <div className="unclear">
          <dt>
            <span className="tag">Unclear</span>
          </dt>
          <dd>“ASAP”. Which date is that?</dd>
        </div>
        <div className="missing">
          <dt>
            <span className="tag">Missing</span>
          </dt>
          <dd>Which pages, who writes the text, and what counts as finished</dd>
        </div>
      </dl>
    </figure>
  );
}
