import { ArrowRight, Globe, RefreshCw, Share2, User } from 'lucide-react';
import type { TodoList } from '../types/todo';

interface PublicExploreViewProps {
  publicLists: TodoList[];
  currentUserId: string | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenPublicList: (list: TodoList) => void;
  onCopyShareLink: (listId: string) => void;
}

export function PublicExploreView({
  publicLists,
  currentUserId,
  loading,
  onRefresh,
  onOpenPublicList,
  onCopyShareLink,
}: PublicExploreViewProps) {
  return (
    <div className="explore-stack">
      <div className="section-heading-row">
        <div>
          <h1 className="view-title">公开清单广场</h1>
          <p className="view-subtitle">
            浏览社区或自己设为「公开」的待办清单，查看任务进度并在评论区交流
          </p>
        </div>

        <button
          id="btn-refresh-explore"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          刷新列表
        </button>
      </div>

      {loading ? (
        <div className="panel-card skeleton-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton-row">
              <div className="skeleton-line" style={{ maxWidth: '60%' }} />
            </div>
          ))}
        </div>
      ) : publicLists.length === 0 ? (
        <div className="panel-card empty-state">
          <div className="empty-icon">
            <Globe size={22} />
          </div>
          <h2 className="empty-title">暂时还没有公开清单</h2>
          <p className="empty-desc">
            你可以在左侧创建一个新清单并将其可见性设为「公开」，即可展示在这里并分享给他人评论。
          </p>
        </div>
      ) : (
        <div className="explore-grid">
          {publicLists.map((list) => {
            const isMine = currentUserId === list.owner_id;
            return (
              <article key={list.id} className="panel-card explore-card">
                <div className="explore-card-top">
                  <span className="visibility-badge is-public">
                    <Globe size={12} />
                    公开清单
                  </span>
                  {isMine && <span className="author-pill">我的清单</span>}
                </div>

                <h2 className="explore-card-title">{list.title}</h2>
                <p className="explore-card-desc">
                  {list.description || '这份公开清单未填写简介，点击进入查看全部任务进度与讨论。'}
                </p>

                <div className="explore-card-footer">
                  <span className="explore-author">
                    <User size={13} />
                    {list.owner_name || '成员'}
                  </span>

                  <div className="explore-card-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => onCopyShareLink(list.id)}
                      title="复制公开分享链接"
                      aria-label={`复制 ${list.title} 分享链接`}
                    >
                      <Share2 size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onOpenPublicList(list)}
                    >
                      <span>进入查看</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
