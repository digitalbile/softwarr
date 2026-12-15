package prowlarr

import (
	"cmp"
	"encoding/json"
	"net/url"
	"strings"
	"time"

	"github.com/digitalbile/softwarr/internal/torrentfile"
)

// Release is one search result from Prowlarr. Its download links often carry
// an indexer API key or a tracker passkey, so they never appear in its JSON;
// use MarshalStored for the database and sealed tokens. InfoURL, the release's
// page on the tracker, is left out too: handlers add it for admins only.
type Release struct {
	GUID        string    `json:"guid"`
	Title       string    `json:"title"`
	Indexer     string    `json:"indexer"`
	IndexerID   int       `json:"indexerId"`
	Protocol    string    `json:"protocol"` // "torrent" | "usenet"
	Size        int64     `json:"size"`
	PublishDate time.Time `json:"publishDate"`
	Seeders     *int      `json:"seeders"`
	Leechers    *int      `json:"leechers"`
	Grabs       *int      `json:"grabs"`
	DownloadURL string    `json:"-"`
	MagnetURL   string    `json:"-"`
	InfoHash    string    `json:"infoHash"`
	Categories  []int     `json:"categories"`
	InfoURL     string    `json:"-"`
	// FileCount is nil when the indexer doesn't say.
	FileCount    *int     `json:"fileCount"`
	IndexerFlags []string `json:"indexerFlags"`
}

// stored is a Release with its download links, as kept server side.
type stored struct {
	Release
	DownloadURL string `json:"downloadUrl"`
	MagnetURL   string `json:"magnetUrl"`
	InfoURL     string `json:"infoUrl"`
}

// MarshalStored encodes r with its download links, for the database and
// sealed tokens. The result must never be sent to a browser.
func MarshalStored(r Release) ([]byte, error) {
	return json.Marshal(stored{Release: r, DownloadURL: r.DownloadURL, MagnetURL: r.MagnetURL, InfoURL: r.InfoURL})
}

// UnmarshalStored decodes a release written by MarshalStored.
func UnmarshalStored(b []byte) (Release, error) {
	var s stored
	if err := json.Unmarshal(b, &s); err != nil {
		return Release{}, err
	}
	r := s.Release
	r.DownloadURL, r.MagnetURL, r.InfoURL = s.DownloadURL, s.MagnetURL, s.InfoURL
	return r, nil
}

// Key identifies a release across searches: the infohash when known, else the
// indexer GUID, else the title.
func (r Release) Key() string {
	switch {
	case r.InfoHash != "":
		return "ih:" + strings.ToLower(r.InfoHash)
	case r.GUID != "":
		return "guid:" + r.GUID
	default:
		return "title:" + r.Title
	}
}

// Indexer is a configured Prowlarr indexer.
type Indexer struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	Protocol string `json:"protocol"`
	Enabled  bool   `json:"enabled"`
	// Categories lists the category ids the indexer offers, subcategories
	// included. The browser doesn't need them.
	Categories []int `json:"-"`
}

// Supports reports whether the indexer offers anything in the same top-level
// group (PC, Console and so on) as one of categories. No categories means no
// filter, and an indexer that reports no categories isn't ruled out.
func (i Indexer) Supports(categories []int) bool {
	if len(categories) == 0 || len(i.Categories) == 0 {
		return true
	}
	for _, want := range categories {
		for _, have := range i.Categories {
			if have/1000 == want/1000 {
				return true
			}
		}
	}
	return false
}

// wireRelease mirrors Prowlarr's JSON, where fields may be null or absent.
type wireRelease struct {
	GUID        string         `json:"guid"`
	Title       string         `json:"title"`
	Indexer     string         `json:"indexer"`
	IndexerID   int            `json:"indexerId"`
	Protocol    string         `json:"protocol"`
	Size        int64          `json:"size"`
	PublishDate time.Time      `json:"publishDate"`
	Seeders     *int           `json:"seeders"`
	Leechers    *int           `json:"leechers"`
	Grabs       *int           `json:"grabs"`
	DownloadURL string         `json:"downloadUrl"`
	MagnetURL   string         `json:"magnetUrl"`
	InfoHash    string         `json:"infoHash"`
	Categories  []wireCategory `json:"categories"`
	InfoURL     string         `json:"infoUrl"`
	CommentURL  string         `json:"commentUrl"`
	Files       *int           `json:"files"`
	// Raw, so an unexpected shape drops the flags instead of failing the search.
	IndexerFlags json.RawMessage `json:"indexerFlags"`
}

type wireCategory struct {
	ID            int            `json:"id"`
	SubCategories []wireCategory `json:"subCategories"`
}

func (w wireRelease) release() Release {
	r := Release{
		GUID: w.GUID, Title: w.Title, Indexer: w.Indexer, IndexerID: w.IndexerID,
		Protocol: w.Protocol, Size: w.Size, PublishDate: w.PublishDate,
		Seeders: w.Seeders, Leechers: w.Leechers, Grabs: w.Grabs,
		DownloadURL: w.DownloadURL, MagnetURL: w.MagnetURL, InfoHash: w.InfoHash,
		Categories: flattenCategories(nil, w.Categories),
		InfoURL:    webURL(cmp.Or(w.InfoURL, w.CommentURL)), FileCount: w.Files,
	}
	if r.InfoHash == "" && r.MagnetURL != "" {
		r.InfoHash, _ = torrentfile.ParseMagnet(r.MagnetURL)
	}
	if json.Unmarshal(w.IndexerFlags, &r.IndexerFlags) != nil || r.IndexerFlags == nil {
		r.IndexerFlags = []string{}
	}
	return r
}

// webURL returns raw when it is an absolute http or https URL, else "". It
// keeps a bad indexer definition from putting a javascript: link in the page.
func webURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return ""
	}
	return raw
}

func flattenCategories(out []int, cats []wireCategory) []int {
	if out == nil {
		out = []int{}
	}
	for _, c := range cats {
		out = append(out, c.ID)
		out = flattenCategories(out, c.SubCategories)
	}
	return out
}
