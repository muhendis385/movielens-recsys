import numpy as np
from scipy.sparse import csr_matrix
from sklearn.metrics.pairwise import cosine_similarity


class PopularityModel:
    """Herkese, train'de en çok beğenilen filmleri önerir."""

    def __init__(self):
        self.name = "popularity"

    def fit(self, train): 
        self.populer = np.asarray(train.sum(axis=0)).ravel().astype(np.float32)
        return self

    def score(self, start, end):
        return np.tile(self.populer, (end - start, 1))


class ItemKNN:
    """Item-based CF: bir film, onu beğenen kullanıcı kümeleri benzer olan filmlere benzer."""
    
    def __init__(self, n_neighbors=50):
        self.n_neighbors = n_neighbors
        self.name = f"item_knn_{n_neighbors}"

    def fit(self, train):
        self.train = train
        # (film x film) cosine benzerliği; sütunlar = filmler olduğu için train.T alınır
        sim = cosine_similarity(train.T.tocsr(), dense_output=True).astype(np.float32)
        np.fill_diagonal(sim, 0.0)  # kendine benzerlik 0 olsun mesela A filmi ile A filmi önerilmesin

        # Her film için yalnızca en benzer n_neighbors komşuyu tut
        n = sim.shape[0] # film sayısı
        k = min(self.n_neighbors, n - 1) #bir filmin kendisi hariç komşuları olabilir
        top = np.argpartition(sim, -k, axis=1)[:, -k:]
        mask = np.zeros_like(sim, dtype=bool)
        mask[np.arange(n)[:, None], top] = True
        self.sim = csr_matrix(np.where(mask, sim, 0.0))
        return self

    def score(self, start, end):
        # kullanıcının beğendiği filmlerin komşularına benzerlik puanı toplanır
        scores = self.train[start:end] @ self.sim
        return scores.toarray().astype(np.float32, copy=False)


def recommend(model, train, k=10, batch=1000):
    #k = 10 # her kullanıcı için kaç öneri döndürülecek
    #batch = 1000 # her seferinde kaç kullanıcı için öneri yapılacak
    """Her kullanıcı için, daha önce beğendikleri hariç ilk k filmi döndürür.
    Dönen indeksler matris indeksleridir (gerçek movie_id değil)."""
    n_users = train.shape[0]
    top_items = np.empty((n_users, k), dtype=np.int32)
    top_scores = np.empty((n_users, k), dtype=np.float32)

    for start in range(0, n_users, batch):
        end = min(start + batch, n_users)
        scores = model.score(start, end)
        seen = train[start:end].toarray() > 0
        scores[seen] = -np.inf  # görülenleri ele

        idx = np.argpartition(-scores, k - 1, axis=1)[:, :k]
        part = np.take_along_axis(scores, idx, axis=1)
        order = np.argsort(-part, axis=1)
        top_items[start:end] = np.take_along_axis(idx, order, axis=1)
        top_scores[start:end] = np.take_along_axis(part, order, axis=1)

    return top_items, top_scores